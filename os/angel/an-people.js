/* ANGEL.NET 2 · 人與社群（an-people.js）：個人頁（追蹤、靜音、封鎖、和你的關係、和別人的關係、最近做了什麼）、
 * 我的空間（你自己的個人頁，用 an-core.js 的 AN.page 骨架：封面、頭像、數字、貼文／關係／最近三個分頁）、
 * 帳號列表（第一列是我的空間）、主題社群（加入、在社群發文）、公共事件（連到城市新聞）。
 * 連結或舊頭像指到不在的帳號、社群：AN.gone 照實說找不到。 */
(function () {
  'use strict';
  var AN = window.AN, esc = AN.esc, svg = AN.svg, IC = AN.IC;

  function meter(label, v, fr) {
    v = Math.max(0, Math.min(1, +v || 0));
    return '<div class="an-meter' + (fr ? ' fr' : '') + '" role="meter" aria-label="' + label + '" aria-valuemin="0" aria-valuemax="100" aria-valuenow="' + Math.round(v * 100) + '"><small>' + label + '</small><i><b style="transform:scaleX(' + v.toFixed(2) + ')"></b></i></div>';
  }
  var ACT = { post: '發了動態', quote: '引用了貼文', comment: '留言給', like: '按讚給', follow: '追蹤了', unfollow: '取消追蹤', join: '加入', leave: '退出', news: '報導', event: '發起活動', story: '更新了限時動態' };
  // 「最近」一列的文字：社群寫出名字；不認得的動作不顯示英文代號
  function logText(l) {
    var t = l.target, g = t && t.kind === 'community', note = l.note ? '：' + l.note : '';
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

  // ---------- 我的空間：你自己的個人頁（頂部頭像、「帳號」第一列、你貼文旁的頭像都開這裡） ----------
  // 只放真的資料：名字和頭像跟餘溫的個人資料同一份，數字、貼文、關係、最近都是 /api/an/account/me 回的。
  // 唯一的動作是「發一則動態」（跟右下角的按鈕同一個）；還沒做的（封面、簡介、置頂）不放按鈕。
  function mySpace(a) {
    var posts = a.feed.length ? AN.listHTML(a.feed) + AN.pageBtn('author', a.id, a, '載入更早的貼文')
      : AN.empty('你還沒有發過動態', '發的動態會出現在這裡；設成「只有自己」或「熟人」的會標鎖頭。');
    return AN.page({
      key: 'me', who: a, title: a.name || '你', sub: ['你的個人頁'], note: '名字和頭像跟你在餘溫的個人資料同一份。',
      stats: [[a.posts, '貼文'], [a.followers, '追蹤者', 'data-followers'], [a.following, '追蹤中']],
      actions: AN.LIVE ? '<button type="button" class="an-btn sm" data-op="compose">' + svg('<path d="M12 5v14M5 12h14"/>') + '發一則動態</button>' : '',
      tabs: [
        { id: 'posts', label: '貼文', count: a.posts, html: posts },
        { id: 'ties', label: '關係', count: (a.ties || []).length, html: a.ties && a.ties.length ? '<p class="an-hint an-ptip">你和角色們之間：來自你們在餘溫的相處，和在這裡的互動。</p>' + tiesHTML(a.ties) : AN.empty('還沒有關係紀錄', '在餘溫和角色聊天、在這裡互動之後，會在這裡看到你們有多熟。') },
        { id: 'log', label: '最近', html: a.log && a.log.length ? logHTML(a.log) : AN.empty('還沒有動作紀錄', '你在這裡追蹤、加入社群、發文之後會記在這裡。') }
      ]
    });
  }

  // ---------- 個人頁 ----------
  AN.on('profile', function (el) { AN.openProfile(el.getAttribute('data-id')); });
  AN.on('me', function () { AN.openProfile('me'); });
  AN.openProfile = function (raw) {
    var id = AN.cleanId(raw);
    if (!id) { if (raw) AN.panel({ title: '個人頁', aside: true, key: 'acc:bad', body: AN.gone('bad') }); return; }
    var box = AN.panel({ title: id === 'me' ? '我的空間' : '個人頁', aside: true, key: 'acc:' + id, body: AN.skel(2) });
    let revision=0;
    function load() {
      const current=++revision;
      return AN.api('/api/an/account/' + encodeURIComponent(id)).then(function (a) {
        if (!box.isConnected || current!==revision) return;
        AN.remember(a.feed);
        if (a.id === 'me') {
          box.innerHTML = mySpace(a);
          // 發完回到這一頁時重讀，新貼文和數字馬上看得到
          var c = box.querySelector('[data-op="compose"]');
          if (c) c.addEventListener('click', function () { AN.compose({ done: function () { if (box.isConnected) load(); } }); });
          return;
        }
        var me = false, blocked = a.block === 'block', muted = a.block === 'mute';
        var h = '<section class="an-prof"><div class="an-prof-h">' + AN.av(a, 72) + '<div style="min-width:0"><h3>' + esc(a.name) + AN.badge(a) + '</h3><div class="an-sub">' + esc(a.handle) + (a.tag ? '<span aria-hidden="true">·</span>' + esc(a.tag) : '') + (a.gone ? '<span aria-hidden="true">·</span>已停用' : '') + '</div></div></div>';
        if (a.bio) h += '<p class="an-bio">' + esc(a.bio) + '</p>';
        if (a.interests && a.interests.length) h += '<div class="an-chips">' + a.interests.map(function (x) { return '<span class="an-chip">' + esc(x) + '</span>'; }).join('') + '</div>';
        h += '<div class="an-stats"><div><b>' + a.posts + '</b><small>貼文</small></div><div><b data-followers>' + a.followers + '</b><small>追蹤者</small></div><div><b>' + a.following + '</b><small>追蹤中</small></div></div>';
        if (!me) {
          h += '<div class="an-btns">' + (blocked ? '<button type="button" class="an-btn ghost sm" data-op="none">解除封鎖</button>' :
            '<button type="button" class="an-btn sm' + (a.followed ? ' ghost' : '') + '" data-op="follow" aria-pressed="' + a.followed + '">' + (a.followed ? '已追蹤' : '追蹤') + '</button>' +
            (muted ? '<button type="button" class="an-btn ghost sm" data-op="none">取消靜音</button>' : '<button type="button" class="an-btn ghost sm" data-op="mute">靜音</button>') +
            (a.sys ? '' : '<button type="button" class="an-btn danger sm" data-op="block">封鎖</button>')) + '</div>';
          if (blocked) h += '<p class="an-hint">你封鎖了這個帳號：看不到對方的貼文和留言，對方也不會回應你。</p>';
          else if (muted) h += '<p class="an-hint">已靜音：這個帳號的貼文不會出現在動態裡，但還是可以在這裡看到。</p>';
        }
        if (!a.sys && !me) {
          h += '<div class="an-card"><b style="font-family:var(--serif)">TA 和你</b>' + (a.toMe ? '<div class="an-meters" style="grid-template-columns:repeat(2,minmax(0,1fr))">' + meter('熟悉', a.toMe.fam) + meter('信任', a.toMe.trust) + '</div><p class="an-hint" style="margin-top:8px">' + (a.toMe.follow ? 'TA 追蹤了你。' : 'TA 還沒追蹤你。') + '這些數字來自你們在餘溫的相處，和在這裡的互動。</p>' : '<p class="an-hint" style="margin-top:6px">你們還不太熟。</p>') + '</div>';
        }
        if (a.style || (a.habit && (a.habit.perDay || a.habit.sleep))) {
          var hb = [];
          if (a.habit && a.habit.perDay) hb.push('一天最多發 ' + a.habit.perDay + ' 則');
          if (a.habit && a.habit.sleep) hb.push('睡覺時間：' + (Array.isArray(a.habit.sleep) ? a.habit.sleep.join('–') : a.habit.sleep));
          if (a.style) hb.push(a.style);
          h += '<p class="an-hint">' + esc(hb.join('｜')) + '</p>';
        }
        h += '</section>';
        if (a.ties && a.ties.length) h += '<section><div class="an-sec"><h2>TA 的關係</h2><small>' + a.ties.length + '</small></div>' + tiesHTML(a.ties) + '</section>';
        if (a.log && a.log.length) h += '<section><div class="an-sec"><h2>最近</h2></div>' + logHTML(a.log) + '</section>';
        h += '<section><div class="an-sec"><h2>貼文</h2></div>' + (blocked ? '<p class="an-hint">封鎖中，不顯示貼文。</p>' : a.feed.length ? AN.listHTML(a.feed) + AN.pageBtn('author', a.id, a, '載入更早的貼文') : '<p class="an-hint">還沒有貼文。</p>') + '</section>';
        box.innerHTML = h;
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
            } else AN.setBlock(a, op).then(function (ok) { if (ok && box.isConnected) load(); });
          });
        });
      }).catch(function (e) {
        if (!box.isConnected || current!==revision) return;
        if (e && e.kind === 'missing') { box.innerHTML = AN.gone('account'); return; }
        box.innerHTML = AN.fail(e, 'retry-acc');
        var r = box.querySelector('[data-a="retry-acc"]');
        if (r) r.addEventListener('click', function (ev) { ev.stopPropagation(); box.innerHTML = AN.skel(2); load(); });
      });
    }
    load();
  };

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
  AN.renderEvents = function (el) {
    return AN.api('/api/an/events').then(function (r) {
      var list = r.events || [];
      var head = '<div class="an-sec"><h2>公共事件</h2><small>世界頻道的組隊結果、你發起的活動</small><button type="button" class="an-link" data-a="newevent">發起活動</button></div>';
      if (!list.length) { el.innerHTML = head + AN.empty('還沒有事件', '世界頻道組隊回來、或你發起活動時，事件會出現在這裡，城市新聞會報導，相關的角色會在動態裡提起。', '<button type="button" class="an-btn sm" data-a="newevent">發起活動</button>'); return; }
      el.innerHTML = head + '<div class="an-list">' + list.map(function (e) {
        return '<article class="an-post"><div class="an-who"><b>' + esc(e.title) + '</b><time datetime="' + new Date(e.at).toISOString() + '">' + AN.when(e.at) + '</time></div>' +
          '<div class="an-sub">' + esc(e.srcLabel) + '</div>' + (e.body ? '<div class="an-txt">' + esc(e.body) + '</div>' : '') +
          (e.actors.length ? '<div class="an-meta"><span class="an-faces" aria-hidden="true">' + e.actors.slice(0, 5).map(function (a) { return AN.av(a, 24); }).join('') + '</span><span>' + e.actors.map(function (a) { return esc(a.id === 'me' ? '你' : a.name); }).join('、') + '</span></div>' : '') +
          (e.news ? '<div class="an-acts" style="margin-left:0"><button type="button" class="an-btn ghost sm" data-a="open" data-id="' + esc(e.news) + '">' + svg(IC.news) + '看新聞和大家的反應</button></div>' : '<p class="an-hint" style="margin-top:6px">城市新聞下次更新時會報導。</p>') + '</article>';
      }).join('') + '</div>';
    });
  };
  AN.on('newevent', function () { AN.compose({ event: true }); });
})();
