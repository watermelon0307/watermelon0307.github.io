/* ANGEL.NET 2 · 人與社群（an-people.js）：個人頁（AN.page 骨架：封面、精選、追蹤、靜音、封鎖、和你的關係、和別人的關係、最近做了什麼；
 * 你的角色多「生命檔案」「TA 的手機」「和 TA 聊天」三個出口，封面和精選可以由你設定：N7）、
 * 我的空間的入口（你自己的個人頁在 an-space.js：AN.openSpace；這裡把 openProfile('me') 轉過去）、
 * 帳號列表（第一列是我的空間）、主題社群（加入、在社群發文）、公共事件（連到城市新聞）。
 * 連結或舊頭像指到不在的帳號、社群：AN.gone 照實說找不到。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC;

  function meter(label, v, fr) {
    v = Math.max(0, Math.min(1, +v || 0));
    return '<div class="an-meter' + (fr ? ' fr' : '') + '" role="meter" aria-label="' + label + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v * 100) + '"><small>' + label + '</small><i><b style="transform:scaleX(' + v.toFixed(2) + ')"></b></i></div>';
  }
  var ACT = { post: '發了動態', quote: '引用了貼文', comment: '留言給', like: '按讚給', follow: '追蹤了', unfollow: '取消追蹤', join: '加入', leave: '退出', news: '報導', event: '發起活動', story: '更新了限時動態' };
  // 「最近」一列的文字：社群寫出名字；不認得的動作不顯示英文代號
  function logText(l) {
    var t = l.target, g = t && t.kind === 'community', note = l.note ? '：' + l.note : '';
    if (l.act==='event_decision') return '社團表態（規則模擬）'+note;
    if (l.act==='event_visit') return '參與活動（規則模擬）'+note;
    if (l.act==='event_meet') return '與'+t.name+'共同參與（規則模擬）'+note;
    if (l.act==='check_in') return '本人報到'+note;
    if (l.act === 'join' || l.act === 'leave') {
      var verb = l.act === 'join' ? '加入' : '退出';
      if (g) return verb + '社群「' + t.name + '」';
      if (l.gone) return verb + '了一個社群（這個社群已經不在了）';
      return l.note || (verb + ' ANGEL.NET');
    }
    if (l.act === 'post' && g) return '在社群「' + t.name + '」發了動態' + note;
    return (ACT[l.act] || '有了新動作') + (t && !g ? ' ' + (t.id === 'me' ? '你' : t.name) : '') + note;
  }
  function row(v, sub, extra) {
    return '<button type="button" class="an-row" data-a="profile" data-id="' + esc(v.id) + '">' + AN.av(v, 40) + '<span class="an-rm"><b>' + esc(v.name) + AN.badge(v) + '</b><small>' + esc(sub || '') + '</small></span>' + (extra || '') + svg(IC.chev) + '</button>';
  }

  function tiesHTML(ties) {
    return '<div class="an-card" style="padding-top:6px;padding-bottom:6px">' + ties.map(function (t) {
      return '<div class="an-tie"><div class="an-tie-h"><button type="button" data-a="profile" data-id="' + esc(t.who.id) + '" aria-label="' + esc(t.who.name) + ' 的個人頁">' + AN.av(t.who, 30) + '</button>' + AN.name(t.who) + (t.follow ? '<span class="an-tag">追蹤中</span>' : '') + '</div>' +
        '<div class="an-meters">' + meter('熟悉', t.fam) + meter('信任', t.trust) + meter('合作', t.coop) + meter('分歧', t.friction, true) + '</div>' + (t.note ? '<p>' + esc(t.note) + '</p>' : '') + '</div>';
    }).join('') + '</div>';
  }
  function logHTML(log) {
    return '<ul class="an-log an-card" style="padding-top:6px;padding-bottom:6px">' + log.map(function (l) {
      return '<li><span>' + esc(logText(l)) + '</span><time>' + AN.when(l.at) + '</time></li>';
    }).join('') + '</ul>';
  }

  // 關係、最近：我的空間（an-space.js）也用同一套
  AN.tiesHTML = tiesHTML; AN.logHTML = logHTML;

  // ---------- 個人頁（角色主頁，N7：用 AN.page 骨架） ----------
  // 封面只讀角色既有的圖片（預設是 TA 的頭像放大、模糊；沒有頭像就用帳號顏色），精選只取真的貼文（你挑的，或最近 7 天最多讚的一則）。
  // 你的角色多三個出口：生命檔案（os/LifeFile.html）、TA 的手機（os/TaPhone.html，上鎖時那一頁照原本的規則先問 TA）、和 TA 聊天；
  // 不是你的角色就照實說為什麼沒有。封面和精選只有你的角色可以改（POST /api/an/account/:id/prof，設定 an:prof，帶 rev）。
  var GO = {
    life: '<path d="M6.5 4.5h9l3 3v12h-12z"/><path d="M15.5 4.5v3h3M9.5 11h6M9.5 14.5h6M9.5 18h3.5"/>',
    phone: '<rect x="7" y="3.5" width="10" height="17" rx="2.5"/><path d="M10.5 6.5h3M11 17.5h2"/>',
    edit: '<path d="M5 19h4L19 9l-4-4L5 15z"/><path d="M13.5 6.5l4 4"/>',
    star: '<path d="M12 4.5l2.2 4.6 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5-3.6-3.5 5-.7z"/>',
    check: '<path d="M6 12.5l4 4 8-9"/>'
  };
  var LINK_WHY = {
    sys: '',
    npc: '新霓市的居民只住在 ANGEL.NET 和新霓市裡，沒有生命檔案、手機和聊天室。',
    other: 'TA 還不是你的角色：生命檔案、TA 的手機和聊天只有你的角色才有。在角色搜尋加入 TA 之後，這裡就會出現。',
    gone: 'TA 已經不在你的角色清單裡，所以打不開生命檔案、手機和聊天；帳號和貼文都還留著。'
  };
  function coverSpec(a) {
    var p = a.prof || {}, c = p.cover || {}, pals = p.palettes || [];
    if (c.kind === 'avatar' && a.avatar) return { kind: 'avatar', url: a.avatar };
    if (c.kind === 'color' && pals[c.i]) return { kind: 'color', a: pals[c.i].colors[0], b: pals[c.i].colors[1] };
    return { kind: 'auto' };
  }
  function goHTML(a) {
    var l = (a.prof && a.prof.links) || { ok: false, why: a.sys ? 'sys' : 'other' };
    if (!l.ok) return LINK_WHY[l.why] ? '<p class="an-hint an-pf-nogo" data-nogo="' + esc(l.why) + '">' + esc(LINK_WHY[l.why]) + '</p>' : '';
    var b = function (k, label, icon) { return '<button type="button" class="an-pf-go" data-go="' + k + '">' + svg(icon) + '<span>' + label + '</span></button>'; };
    return '<div class="an-pf-gos" role="group" aria-label="去看 ' + esc(a.name) + '">' + b('life', '生命檔案', GO.life) + b('phone', 'TA 的手機', GO.phone) + b('chat', '和 TA 聊天', IC.chat) + '</div>' +
      '<p class="an-hint an-pf-gonote">TA 的手機照 TA 的隱私設定：上鎖時，打開後要先問過 TA。</p>';
  }
  function featHTML(a, blocked) {
    var p = a.prof || {}, list = p.featured || [], can = !!p.can && !blocked;
    if (blocked || (!list.length && !p.featGone && !can)) return '';
    var sub = p.featBy === 'you' ? '你挑的' : p.featBy === 'likes' ? '最近 ' + (p.days || 7) + ' 天最多讚 · 依資料整理' : '';
    var h = '<section class="an-sp-blk an-pf-feat" data-feat="' + esc(p.featBy || 'none') + '"><div class="an-sec"><h2>' + svg(GO.star) + '精選</h2>' + (sub ? '<small>' + esc(sub) + '</small>' : '') +
      (can ? '<button type="button" class="an-link an-pf-edit" data-op="prof">' + svg(GO.edit) + '編輯主頁</button>' : '') + '</div>';
    if (p.featGone) h += '<div class="an-sp-note" data-featgone><span>你挑的精選裡有 ' + p.featGone + ' 則已經不在了（刪除了，或你現在看不到），所以不顯示。</span>' + (can ? '<button type="button" class="an-link" data-op="prof">重新挑選</button>' : '') + '</div>';
    if (list.length) h += '<div class="an-card an-sp-pinlist"><div class="an-list">' + list.map(function (x) { return AN.postHTML(x); }).join('') + '</div></div>';
    else if (!p.featGone) h += '<p class="an-hint">最近 ' + (p.days || 7) + ' 天 TA 的貼文還沒有人按讚，所以沒有自動的精選。可以按「編輯主頁」從 TA 的貼文裡挑最多 ' + (p.featMax || 3) + ' 則。</p>';
    return h + '</section>';
  }
  AN.canMessageRole = function (a) {
    return !!(a?.id && a.ai && a.mine && !a.gone && !a.sys && (a.kind === 'char' || a.kind === 'official') &&
      AN.LIVE && W.conversationIntent && W.go);
  };
  AN.on('role-chat', function (btn) {
    const row = btn.closest('.an-timeline-post');
    const a = row && AN.POSTS.get(row.dataset.post)?.author;
    if (AN.canMessageRole(a) && AN.main.contains(btn)) chatOpen(a, btn);
  });
  function chatOpen(a, btn) {
    if (!(W.conversationIntent && W.go)) { AN.toast('從餘溫的「聊天」打開 ANGEL.NET，才回得去聊天'); return; }
    if (btn.disabled || !W.isCurrentProfile()) return;
    const current = () => btn.isConnected && W.isCurrentProfile() &&
      !document.documentElement.matches('.wos-parked,.wos-covered') && !btn.closest('[inert]');
    btn.disabled = true;
    AN.api('/api/characters/' + encodeURIComponent(a.id) + '/home?view=conversation').then(function (x) {
      if (!current()) return;
      if (x && x.conversationId && W.conversationIntent.send(x.conversationId)) W.go('Main.dc.html');
      else AN.toast('找不到和 TA 的聊天室');
    }).catch(function (e) { if (current()) AN.toast('找不到和 TA 的聊天室：' + AN.why(e)); }).finally(function () { btn.disabled = false; });
  }
  function goOut(a, k, btn) {
    if (k === 'chat') { chatOpen(a, btn); return; }
    if (!W.go) { AN.toast('從餘溫的「聊天」打開 ANGEL.NET，才打得開' + (k === 'life' ? '生命檔案' : ' TA 的手機')); return; }
    // 生命檔案讀 sessionStorage「warmth.life.char」（已經開著時回到前景也讀）；TA 的手機讀網址 ?c=，回到前景時讀「warmth.taphone.char」
    try { sessionStorage.setItem(k === 'life' ? 'warmth.life.char' : 'warmth.taphone.char', a.id); } catch (e) { /* 網址的 ?c= 也帶著 */ }
    W.go(k === 'life' ? 'LifeFile.html?c=' + encodeURIComponent(a.id) : 'TaPhone.html?c=' + encodeURIComponent(a.id));
  }

  AN.on('profile', function (el) { AN.openProfile(el.getAttribute('data-id')); });
  AN.on('me', function () { AN.openProfile('me'); });
  AN.openProfile = function (raw) {
    var id = AN.cleanId(raw);
    if (!id) { if (raw) AN.panel({ title: '個人頁', aside: true, key: 'acc:bad', body: AN.gone('bad') }); return; }
    if (id === 'me' && AN.openSpace) { AN.openSpace(); return; }   // 頂部頭像、「帳號」第一列、你貼文旁的頭像、?u=me 都到我的空間
    var box = AN.panel({ title: '個人頁', aside: true, key: 'acc:' + id, body: AN.skel(2) });
    let revision=0, pendingRefresh=false, tab='posts';
    box.refreshProfile=visible=>{
      const current=++revision;
      tab=box.querySelector('.an-ptabs [aria-selected=true]')?.dataset.tab || tab;
      pendingRefresh=true;
      box.innerHTML=AN.skel(2);
      if(visible)queueMicrotask(()=>{
        if(current===revision && box.isConnected && !worldDead)load();
      });
    };
    box.resumeProfile=()=>{ if(pendingRefresh && box.isConnected)load(); };
    function load() {
      pendingRefresh=true;
      const current=++revision;
      return AN.api('/api/an/account/' + encodeURIComponent(id)).then(function (a) {
        if (!box.isConnected || current!==revision || worldDead) return;
        pendingRefresh=false;
        AN.remember(a.feed);
        if (a.prof && a.prof.featured) AN.remember(a.prof.featured);
        var me = a.id === 'me', blocked = a.block === 'block', muted = a.block === 'mute';   // an-space.js 沒載入時的退路：自己的頁面不放追蹤、封鎖
        var acts = me ? '' : blocked ? '<button type="button" class="an-btn ghost sm" data-op="none">解除封鎖</button>' :
          '<button type="button" class="an-btn sm' + (a.followed ? ' ghost' : '') + '" data-op="follow" aria-pressed="' + a.followed + '">' + (a.followed ? '已追蹤' : '追蹤') + '</button>' +
          (muted ? '<button type="button" class="an-btn ghost sm" data-op="none">取消靜音</button>' : '<button type="button" class="an-btn ghost sm" data-op="mute">靜音</button>') +
          (a.sys ? '' : '<button type="button" class="an-btn danger sm" data-op="block">封鎖</button>');
        var after = '';
        if (!me && blocked) after += '<p class="an-hint">你封鎖了這個帳號：看不到對方的貼文和留言，對方也不會回應你。</p>';
        else if (!me && muted) after += '<p class="an-hint">已靜音：這個帳號的貼文不會出現在動態裡，但還是可以在這裡看到。</p>';
        if (!me) after += goHTML(a);
        if (!a.sys && !me) {
          after += '<div class="an-pf-tome"><div class="an-card"><b style="font-family:var(--serif)">TA 和你</b>' + (a.toMe ? '<div class="an-meters" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + meter('熟悉', a.toMe.fam) + meter('信任', a.toMe.trust) + '</div><p class="an-hint" style="margin-top:8px">' + (a.toMe.follow ? 'TA 追蹤了你。' : 'TA 還沒追蹤你。') + '這些數字來自你們在餘溫的相處，和在這裡的互動。</p>' : '<p class="an-hint" style="margin-top:6px">你們還不太熟。</p>') + '</div></div>';   // 包一層：AN.page 給直接的子元素 4px 左右留白，卡片自己的留白不能被蓋掉
        }
        var hb = [];
        if (a.habit && a.habit.perDay) hb.push('一天最多發 ' + a.habit.perDay + ' 則');
        if (a.habit && a.habit.sleep) hb.push('睡覺時間：' + (Array.isArray(a.habit.sleep) ? a.habit.sleep.join('–') : a.habit.sleep));
        if (a.style) hb.push(a.style);
        if (hb.length) after += '<p class="an-hint">' + esc(hb.join('｜')) + '</p>';
        if (!me) after += featHTML(a, blocked);
        var sub = [a.handle]; if (a.tag) sub.push(a.tag); if (a.gone) sub.push('已停用');
        box.innerHTML = AN.page({
          key: 'acc:' + a.id, cls: 'an-prof', who: a, title: a.name, badge: AN.badge(a), tab: tab, sub: sub,
          cover: coverSpec(a), bio: a.bio, chips: a.interests,
          stats: [[a.posts, '貼文'], [a.followers, '追蹤者', 'data-followers'], [a.following, '追蹤中']],
          actions: acts, after: after,
          tabs: [
            { id: 'posts', label: '貼文', count: a.posts, html: blocked ? '<p class="an-hint">封鎖中，不顯示貼文。</p>' : a.feed.length ? AN.listHTML(a.feed) + AN.pageBtn('author', a.id, a, '載入更早的貼文') : AN.empty('還沒有貼文', a.sys ? '有活動或世界事件時，城市新聞會在這裡報導。' : 'TA 發的動態會出現在這裡。') },
            { id: 'ties', label: me ? '關係' : 'TA 的關係', count: (a.ties || []).length, html: a.ties && a.ties.length ? AN.tiesHTML(a.ties) : AN.empty('還沒有關係紀錄', '在這裡互動、或在餘溫的設定裡有關係的帳號，會列在這裡。') },
            { id: 'log', label: '最近', html: a.log && a.log.length ? AN.logHTML(a.log) : AN.empty('還沒有動作紀錄', '追蹤、加入社群、發文之後會記在這裡。') }
          ]
        });
        const follow=box.querySelector('[data-op=follow]'), count=box.querySelector('[data-followers]');
        let target=!!a.followed, pending=false;
        function paintFollow() {
          if (current!==revision || !follow) return;
          follow.setAttribute('aria-pressed',String(target));
          follow.setAttribute('aria-busy',String(pending));
          follow.classList.toggle('ghost',target);
          follow.textContent=target?'已追蹤':'追蹤';
          if (count) count.textContent=String(Math.max(0,a.followers + Number(target) - Number(a.followed)));
        }
        async function setFollow() {
          target=!target;
          if (pending) return paintFollow();
          pending=true; paintFollow();
          try {
            while (target!==a.followed && current===revision) {
              const on=target;
              const result=await AN.api('/api/an/follow',{target:a.id,on});
              if (result?.follow!==on) throw new Error('沒有收到追蹤確認');
              a.followers=Math.max(0,a.followers+(on?1:-1));
              a.followed=on;
              paintFollow();
            }
            if (current===revision && box.isConnected) AN.toast(target?'已追蹤 '+a.name:'已取消追蹤');
            if (AN.S.tab==='follow') AN.reload(true);
          } catch(e) {
            target=a.followed;
            if (current===revision && box.isConnected) AN.toast(AN.why(e));
          } finally { pending=false; paintFollow(); }
        }
        box.querySelectorAll('[data-op]').forEach(function (b) {
          b.addEventListener('click', function () {
            var op = b.getAttribute('data-op');
            if (op === 'follow') {
              setFollow();
            } else if (op === 'prof') openProfEdit(a, function () { if (box.isConnected) load(); });
            else AN.setBlock(a, op).then(function (ok) { if (ok && box.isConnected) load(); });
          });
        });
        box.querySelectorAll('[data-go]').forEach(function (b) { b.addEventListener('click', function () { goOut(a, b.getAttribute('data-go'), b); }); });
      }).catch(function (e) {
        if (!box.isConnected || current!==revision || worldDead) return;
        pendingRefresh=false;
        if (e && e.kind === 'missing') { box.innerHTML = AN.gone('account'); return; }
        box.innerHTML = AN.fail(e, 'retry-acc');
        var r = box.querySelector('[data-a="retry-acc"]');
        if (r) r.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(); });
      });
    }
    load();
  };

  // ---------- 編輯角色主頁（只有你的角色）：封面（TA 的頭像／帳號顏色／四組配色）、精選（最多 3 則 TA 自己的貼文） ----------
  function openProfEdit(a, done) {
    var p = a.prof || {}, pals = p.palettes || [], max = p.featMax || 3;
    var st = { cover: p.coverBy === 'you' ? p.cover : null, feat: (p.featBy === 'you' ? p.featured : []).map(function (x) { return x.id; }), rev: p.rev || 0 };
    var pool = [], seen = {};
    (p.featBy === 'you' ? p.featured : []).concat(a.feed || []).forEach(function (x) { if (x && !seen[x.id] && (x.kind === 'post' || x.kind === 'quote')) { seen[x.id] = 1; pool.push(x); } });
    var covers = (p.avatar ? [{ v: 'avatar', label: 'TA 的頭像', html: AN.av(a, 36) }] : [])
      .concat([{ v: 'auto', label: '帳號的顏色', html: '<i class="an-cover" style="--h:' + AN.hue(a.id) + '"></i>' }])
      .concat(pals.map(function (x, i) { return { v: 'c' + i, label: '純色：' + x.name, style: '--cv-a:' + x.colors[0] + ';--cv-b:' + x.colors[1], html: '<i class="an-cover solid"></i>' }; }));
    function ck(c) { return !c ? '' : c.kind === 'color' ? 'c' + c.i : c.kind; }
    function defKey() { return p.avatar ? 'avatar' : 'auto'; }
    var body = AN.panel({ title: '編輯 ' + a.name + ' 的主頁', key: 'prof-edit:' + a.id, body:
      '<div class="an-sp-prev an-pf-prev" data-prev aria-hidden="true"></div>' +
      '<div class="an-field"><span id="an-pf-cl">封面</span><div class="an-sp-sws" role="radiogroup" aria-labelledby="an-pf-cl">' +
      covers.map(function (c) { return '<button type="button" role="radio" class="an-sw-o" data-g="cover" data-v="' + esc(c.v) + '" aria-checked="false" aria-label="' + esc(c.label) + '"' + (c.style ? ' style="' + c.style + '"' : '') + '>' + c.html + '</button>'; }).join('') + '</div>' +
      '<p class="an-hint">封面只用 TA 已經有的頭像或配色，不會生成圖片。' + (p.avatar ? '' : 'TA 還沒有頭像圖片，所以沒有「TA 的頭像」這個選項。') + '</p></div>' +
      '<div class="an-field"><span id="an-pf-fl">精選</span><p class="an-hint" data-fh aria-live="polite"></p>' +
      (pool.length ? '<div class="an-rows an-cl-pick an-pf-pick" role="group" aria-labelledby="an-pf-fl">' + pool.map(function (x) {
        return '<button type="button" class="an-row an-cl-o" role="checkbox" aria-checked="false" data-post="' + esc(x.id) + '"><span class="an-rm"><b class="an-pf-pt">' + esc(x.text) + '</b><small>' + (x.genLabel ? '<span class="an-gen">' + esc(x.genLabel) + '</span> · ' : '') + AN.when(x.at) + ' · ' + x.likes + ' 個讚</small></span><span class="an-cl-ck" aria-hidden="true">' + svg(GO.check) + '</span></button>';
      }).join('') + '</div><p class="an-hint">列出 TA 最近的 ' + pool.length + ' 則動態和引用。沒有挑的時候，主頁顯示最近 ' + (p.days || 7) + ' 天按讚最多的一則（依資料整理）。</p>'
        : '<p class="an-hint">TA 還沒有可以當精選的動態或引用。</p>') + '</div>' +
      '<p class="an-sp-err" data-err role="alert" hidden></p>' +
      '<div class="an-btns"><button type="button" class="an-btn wide an-sp-b" data-save>儲存</button><button type="button" class="an-btn ghost wide an-sp-b" data-reset>全部改回預設</button></div>' });
    var prev = body.querySelector('[data-prev]'), err = body.querySelector('[data-err]'), fh = body.querySelector('[data-fh]'), save = body.querySelector('[data-save]'), reset = body.querySelector('[data-reset]'), sending = false;
    function spec() { var c = st.cover || (p.avatar ? { kind: 'avatar' } : { kind: 'auto' }); return c.kind === 'avatar' ? { kind: 'avatar', url: a.avatar } : c.kind === 'color' && pals[c.i] ? { kind: 'color', a: pals[c.i].colors[0], b: pals[c.i].colors[1] } : { kind: 'auto' }; }
    function paint() {
      prev.innerHTML = AN.coverHTML(a, spec()) + '<div class="an-pf-pv">' + AN.av(a, 48) + '<b>' + esc(a.name) + '</b></div>';
      var k = ck(st.cover) || defKey();
      body.querySelectorAll('.an-sw-o').forEach(function (b) { var on = b.getAttribute('data-v') === k; b.setAttribute('aria-checked', String(on)); b.tabIndex = on ? 0 : -1; b.disabled = sending; });
      body.querySelectorAll('[data-post]').forEach(function (b) { var on = st.feat.indexOf(b.getAttribute('data-post')) >= 0; b.setAttribute('aria-checked', String(on)); b.disabled = sending || (!on && st.feat.length >= max); });
      fh.textContent = '最多 ' + max + ' 則，現在選了 ' + st.feat.length + ' 則' + (st.feat.length >= max ? '（滿了：先取消一則再選別的）' : '') + '。';
      save.disabled = reset.disabled = sending;
    }
    body.querySelectorAll('.an-sw-o').forEach(function (b) {
      b.addEventListener('click', function () { var v = b.getAttribute('data-v'); st.cover = v === 'avatar' || v === 'auto' ? { kind: v } : { kind: 'color', i: +v.slice(1) }; paint(); });
    });
    body.querySelector('.an-sp-sws').addEventListener('keydown', function (e) {
      var all = Array.prototype.slice.call(body.querySelectorAll('.an-sw-o')), i = all.indexOf(document.activeElement);
      if (i < 0 || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return;
      e.preventDefault(); var n = all[(i + (e.key === 'ArrowRight' ? 1 : all.length - 1)) % all.length]; n.click(); n.focus();
    });
    body.querySelectorAll('[data-post]').forEach(function (b) {
      b.addEventListener('click', function () {
        var id = b.getAttribute('data-post'), i = st.feat.indexOf(id);
        if (i >= 0) st.feat.splice(i, 1); else if (st.feat.length < max) st.feat.push(id);
        paint();
      });
    });
    function send(payload, okMsg) {
      if (sending) return;
      sending = true; err.hidden = true; paint();
      AN.api('/api/an/account/' + encodeURIComponent(a.id) + '/prof', Object.assign({ rev: st.rev }, payload)).then(function () {
        AN.toast(okMsg);
        if (AN.sheetEl.contains(body)) AN.closeSheet();
        done();
      }).catch(function (e) {
        sending = false;
        err.hidden = false;
        err.textContent = e && e.status === 409 ? AN.why(e) + '（剛剛的選擇沒有存，關掉後重新打開這一頁再挑一次）' : '沒有存：' + AN.why(e);
        paint();
      });
    }
    save.addEventListener('click', function () { send({ cover: st.cover, feat: st.feat }, '存好了：' + a.name + ' 的主頁'); });
    reset.addEventListener('click', function () { send({ cover: null, feat: [] }, '改回預設了：封面用' + (p.avatar ? ' TA 的頭像' : '帳號的顏色') + '，精選是最近最多讚的一則'); });
    paint();
  }

  // ---------- 帳號列表 ----------
  AN.renderPeople = function (el) {
    return AN.api('/api/an/people').then(function (r) {
      var list = r.people || [], me = AN.S.me && AN.S.me.id === 'me' ? AN.S.me : { id: 'me', name: '你' };
      // 第一列：我的空間（帳號列表本身不含你自己）
      var mine = '<div class="an-rows an-mine">' + row(me, '我的空間：你的貼文、追蹤和最近', '<span class="an-tag">你</span>') + '</div>';
      if (!list.length) { el.innerHTML = mine + AN.empty('還沒有其他帳號', '在餘溫建立或收藏角色後，每位角色會在這裡有自己的帳號。'); return; }
      var g = [['我的角色', list.filter(function (a) { return a.mine; })], ['系統帳號', list.filter(function (a) { return a.sys; })], ['新霓市的居民', list.filter(function (a) { return !a.mine && !a.sys; })]];
      var h = mine + '<p class="an-hint" style="margin-top:12px">除了你，這裡每個帳號都是 AI 角色，畫面上一律標「AI」；城市新聞是只整理真實事件的系統帳號。</p>';
      g.forEach(function (x) {
        if (!x[1].length) return;
        h += '<div class="an-sec"><h2>' + x[0] + '</h2><small>' + x[1].length + '</small></div><div class="an-rows">' + x[1].map(function (a) {
          var tags = [a.tag, a.followed ? '追蹤中' : '', a.block === 'block' ? '已封鎖' : a.block === 'mute' ? '已靜音' : ''].filter(Boolean).join(' · ');
          return row(a, tags + (a.bio ? (tags ? '｜' : '') + a.bio : ''));
        }).join('') + '</div>';
      });
      el.innerHTML = h;
    });
  };

  // ---------- 社群 ----------
  var comms = null;
  AN.loadComms = function (fresh) {
    if (comms && !fresh) return Promise.resolve(comms);
    return AN.api('/api/an/communities').then(function (r) { comms = r.communities || []; return comms; });
  };
  AN.renderComms = function (el) {
    return AN.loadComms(true).then(function (list) {
      if (!list.length) { el.innerHTML = AN.empty('還沒有社群', '有兩個以上的帳號喜歡同一件事時，就會自己成立一個主題社群。'); return; }
      var joined = list.filter(function (c) { return c.joined; }), rest = list.filter(function (c) { return !c.joined; });
      var card = function (c) {
        return '<button type="button" class="an-row" data-a="comm" data-id="' + esc(c.id) + '"><span class="an-rm"><b>' + esc(c.name) + (c.joined ? '<span class="an-tag">已加入</span>' : '') + '</b><small>' + c.members + ' 位成員 · ' + c.posts + ' 則貼文' + (c.last ? ' · ' + AN.when(c.last) : '') + '</small></span>' +
          '<span class="an-faces" aria-hidden="true">' + c.faces.map(function (f) { return AN.av(f, 24); }).join('') + '</span>' + svg(IC.chev) + '</button>';
      };
      var h = '';
      if (joined.length) h += '<div class="an-sec"><h2>你加入的</h2></div><div class="an-rows">' + joined.map(card).join('') + '</div>';
      if (rest.length) h += '<div class="an-sec"><h2>' + (joined.length ? '其他社群' : '主題社群') + '</h2><small>依大家的興趣自己成立</small></div><div class="an-rows">' + rest.map(card).join('') + '</div>';
      el.innerHTML = h;
    });
  };
  AN.on('comm', function (el) { AN.openComm(el.getAttribute('data-id')); });
  AN.openComm = function (raw) {
    var id = AN.cleanId(raw);
    if (!id) { if (raw) AN.panel({ title: '社群', aside: true, key: 'comm:bad', body: AN.gone('bad') }); return; }
    var box = AN.panel({ title: '社群', aside: true, key: 'comm:' + id, body: AN.skel(2) });
    function load() {
      return AN.api('/api/an/community/' + encodeURIComponent(id)).then(function (c) {
        if (!box.isConnected) return;
        box.innerHTML = '<section class="an-prof"><h3 style="font:700 21px/1.3 var(--serif)">' + esc(c.name) + '</h3>' + (c.about ? '<p class="an-bio">' + esc(c.about) + '</p>' : '') +
          '<div class="an-chips"><span class="an-chip">主題 · ' + esc(c.topic) + '</span><span class="an-chip">' + c.members.length + ' 位成員</span></div>' +
          '<div class="an-btns"><button type="button" class="an-btn sm' + (c.joined ? ' ghost' : '') + '" data-op="join">' + (c.joined ? '退出社群' : '加入社群') + '</button>' + (c.joined ? '<button type="button" class="an-btn sm" data-op="post">在這裡發文</button>' : '') + '</div></section>' +
          '<section><div class="an-sec"><h2>成員</h2></div><div class="an-rows">' + c.members.map(function (m) { return row(m, m.tag); }).join('') + '</div></section>' +
          '<section><div class="an-sec"><h2>討論</h2></div>' + (c.posts.length ? AN.listHTML(c.posts) + AN.pageBtn('community', c.id, c, '載入更早的討論') : '<p class="an-hint">還沒有討論。' + (c.joined ? '可以先開一串。' : '加入後就能在這裡發文。') + '</p>') + '</section>';
        box.querySelectorAll('[data-op]').forEach(function (b) {
          b.addEventListener('click', function () {
            if (b.getAttribute('data-op') === 'post') { AN.compose({ community: c.id, done: function () { if (box.isConnected) load(); } }); return; }
            b.disabled = true;
            AN.api('/api/an/community/' + encodeURIComponent(c.id) + '/join', { on: !c.joined }).then(function (r) {
              AN.toast(r.joined ? '已加入 ' + c.name : '已退出 ' + c.name);
              comms = null;
              if (AN.S.tab === 'comm' && AN.reload) AN.reload(true);
              return load();
            }).catch(function (e) { b.disabled = false; AN.toast('沒有成功：' + AN.why(e)); });
          });
        });
      }).catch(function (e) {
        if (!box.isConnected) return;
        if (e && e.kind === 'missing') { box.innerHTML = AN.gone('community'); return; }
        box.innerHTML = AN.fail(e, 'retry-comm');
        var r = box.querySelector('[data-a="retry-comm"]');
        if (r) r.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(); });
      });
    }
    load();
  };

  // ---------- 事件 ----------
  // 每次只替這個可見的分頁排一個最近的狀態變更。步驟只執行本機規則。
  var worldTimer=0, worldDue=0, worldVisible=true, worldDead=false, worldPending=false;
  function worldActive() {
    return !worldDead && AN.LIVE && worldVisible && !document.hidden && AN.S.tab==='events';
  }
  function worldWake() {
    clearTimeout(worldTimer);
    if(!worldActive())return;
    if(worldPending || (worldDue && worldDue<=Date.now())) {
      worldTimer=setTimeout(function(){
        if(!worldActive())return;
        const due=worldDue && worldDue<=Date.now();
        worldPending=false;worldDue=0;
        const next=due ? AN.api('/api/an/world/advance',{}).catch(()=>{}) : Promise.resolve();
        next.then(()=>{if(worldActive())AN.reload(true).catch(()=>{});});
      },90);
    } else if(worldDue)worldTimer=setTimeout(worldWake,Math.max(1,Math.min(2147483000,worldDue-Date.now())));
  }
  AN.worldRendered=function(el,tab) {
    clearTimeout(worldTimer);
    worldDue=0;
    if(tab!=='events')return;
    worldPending=false;
    var jump=AN.S.worldLink;
    delete AN.S.worldLink;
    var target=null;
    el.querySelectorAll('[data-world-id]').forEach(function(card){
      const d=Number(card.dataset.due);
      if(d>0 && (!worldDue || d<worldDue))worldDue=d;
      if(card.dataset.worldId===jump)target=card;
    });
    if(target) {
      target.tabIndex=-1;target.focus({preventScroll:true});target.scrollIntoView({block:'nearest'});
    } else if(jump)AN.toast('這一章已不在最近的事件中');
    worldWake();
  };
  if(W?.onVisibility)W.onVisibility(show=>{
    const returned=!worldVisible && !!show;
    worldVisible=!!show;worldWake();
    if(returned && !worldDead)AN.refreshProfiles(true);
  });
  if(W?.onOwnerChange)W.onOwnerChange(()=>{worldDead=true;clearTimeout(worldTimer);AN.refreshProfiles(false);});
  if(W?.on)W.on(function(e) {
    if(worldDead || e?.type!=='refresh')return;
    if(['an:contacts','an:world','an:events','characters','all'].includes(e.scope))AN.refreshProfiles(worldVisible);
    if(!['an:world','an:events','all'].includes(e.scope))return;
    if(AN.S.tab==='events') { worldPending=true;worldWake(); }
    if(e.scope==='an:world' && AN.worldChanged)AN.worldChanged();
  });
  function worldData(e) {
    const w=e.world;
    if(!w)return '';
    const bounds=[e.startsAt,e.endsAt,w.closeAt].filter(t=>w.enabled && !w.result && t>e.asOf);
    const due=bounds.length?Date.now()+Math.min(...bounds)-e.asOf:0;
    return ' data-world-id="'+esc(e.id)+'" data-due="'+due+'"';
  }
  function worldHTML(e) {
    var w=e.world;
    if(!w)return '';
    var note=w.result || (!w.enabled ? '已暫停世界事件' : e.phase==='finished' ? '活動已結束，等候下一次結算。' :
      w.mine ? '已報到 · 你選擇「'+w.mine+'」' : e.phase==='upcoming' ? '活動開始後可參與。' : '選擇會同時報到，每場限一次。也可以只看角色的選擇。');
    if(!w.result && w.enabled && e.phase!=='finished')note+=' 結束時間 '+AN.full(e.endsAt)+'。';
    const buttons=w.canChoose?['a','b'].map(function(k){
      return '<button type="button" class="an-btn ghost sm" data-a="world-choice" data-id="'+esc(e.id)+'" data-ver="'+Number(e.ver)+'" data-choice="'+k+'">'+esc(k==='a'?w.left:w.right)+'</button>';
    }).join(''):'';
    return '<p class="an-hint" data-world-state>'+esc(note)+'</p>'+(buttons?'<div class="an-btns">'+buttons+'</div>':'');
  }
  AN.on('world-choice',function(b){
    const id=AN.cleanId(b.dataset.id), mount=b.closest('[data-world-id]');
    if(!id || !mount || b.disabled || !worldActive())return;
    mount.querySelectorAll('[data-choice]').forEach(x=>{x.disabled=true;});
    AN.api('/api/an/world/'+encodeURIComponent(id)+'/choice',{ver:Number(b.dataset.ver),choice:b.dataset.choice})
      .then(()=>{if(worldActive())return AN.reload(true);})
      .catch(e=>{if(worldActive())AN.toast(AN.why(e));})
      .finally(()=>{if(mount.isConnected)mount.querySelectorAll('[data-choice]').forEach(x=>{x.disabled=false;});});
  });
  AN.renderEvents = function (el) {
    return AN.api('/api/an/events').then(function (r) {
      var list = r.events || [];
      var head = '<div class="an-sec"><h2>公共事件</h2><small>世界事件與你發起的活動</small><button type="button" class="an-link" data-a="newevent">發起活動</button></div>';
      if (!list.length) { el.innerHTML = head + AN.empty('還沒有事件', '你發起活動時，事件會出現在這裡，城市新聞會報導，相關的角色會在動態裡提起。', '<button type="button" class="an-btn sm" data-a="newevent">發起活動</button>'); return; }
      el.innerHTML = head + '<div class="an-list">' + list.map(function (e) {
        return '<article class="an-post"'+worldData(e)+'><div class="an-who"><b>' + esc(e.title) + '</b><time datetime="' + new Date(e.at).toISOString() + '">' + AN.when(e.at) + '</time></div>' +
          '<div class="an-sub">' + esc(e.srcLabel) + '</div>' + (e.body ? '<div class="an-txt">' + esc(e.body) + '</div>' : '') +
          worldHTML(e) +
          (e.actors.length ? '<div class="an-meta"><span class="an-faces" aria-hidden="true">' + e.actors.slice(0, 5).map(function (a) { return AN.av(a, 24); }).join('') + '</span><span>' + e.actors.map(function (a) { return esc(a.id === 'me' ? '你' : a.name); }).join('、') + '</span></div>' : '') +
          (e.news ? '<div class="an-acts" style="margin-left:0"><button type="button" class="an-btn ghost sm" data-a="open" data-id="' + esc(e.news) + '">' + svg(IC.news) + '看新聞和大家的反應</button></div>' : '<p class="an-hint" style="margin-top:6px">城市新聞下次更新時會報導。</p>') + '</article>';
      }).join('') + '</div>';
    });
  };
  AN.on('newevent', function () { AN.compose({ event: true }); });
})();
