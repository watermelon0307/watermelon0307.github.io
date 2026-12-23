/* 朋友圈（os/Moments.dc.html）裡的角色小號：資料在 os/char-alts.js（window.YWCharAlts）
 * - 每個小號是朋友圈裡的一個「好友」（WHO 的 alt_<id>）：只顯示小號的暱稱和頭像，看不出是誰，除非你認出來
 * - 小號自己發動態：照頻率（很少／普通／常常）用你的 AI、照小號人設＋主號的背景寫；小號頁按「發到朋友圈」的也在這裡貼上
 * - 你發動態時：小號偶爾按讚、偶爾留一句；你回覆小號的留言，小號也會用 AI 回你
 * - 點進小號的朋友圈：多一個「這是誰的小號？」，帶你到小號資料頁（os/Alts.html）按「我知道是你」
 * 小號不加進 NPCS（內建的示範好友），所以內建的罐頭台詞不會套到小號身上。 */
(function () {
  'use strict';
  var W = window.WOS, A = window.YWCharAlts;
  if (!W || !A || window.__altsMoments) return;
  window.__altsMoments = true;

  W.adapt('Moments', function (inst) {
    if (!inst || !inst.WHO || typeof inst.setData !== 'function' || inst.__alts) return;
    inst.__alts = true;
    var GAP = [10, 5, 2.5], busy = false, lastGen = 0, backoff = 0;

    var active = false, names = new Map(), owner = W.draftOwner();
    function sameOwner() { return W.isCurrentProfile() && W.draftOwner() === owner; }
    function automatic() { return active && sameOwner() && inst.state.data.cfg?.bg !== false; }
    function on(a) { return a && a.where && a.where.moments !== false && A.canPost(a); }
    function flash(t) { try { inst.flash(t); } catch (e) { W.toast && W.toast(t); } }
    function aiErr(e) { backoff = Date.now() + 30 * 60000; return e; }

    // ---------- 好友名單：小號登記進 WHO；刪掉的小號連同動態、留言一起拿掉 ----------
    function reg() {
      var alts = A.all(), keys = {};
      alts.forEach(function (a) {
        var f = A.face(a), k = A.key(a), c = names.get(a.cid) || A.charOf(a.cid);
        keys[k] = 1;
        inst.WHO[k] = { who: a.nick, mark: f.mark, color: f.bg, ink: f.ink, job: a.caught ? '是「' + ((c && c.name) || a.cname || 'TA') + '」的小號' : '網友', tag: a.bio || '' };
      });
      var d = inst.state.data, gone = function (k) { return /^alt_/.test(String(k || '')) && !keys[k]; };
      var dirty = d.posts.some(function (p) { return gone(p.by) || p.likes.some(gone) || p.comments.some(function (c) { return gone(c.by) || gone(c.to); }); }) || (d.notes || []).some(function (n) { return gone(n.by); });
      // 還沒清掉之前先給一個名字，畫面不會因為找不到人而出錯
      d.posts.forEach(function (p) { [p.by].concat(p.likes, p.comments.map(function (c) { return c.by; })).forEach(function (k) { if (gone(k) && !(k in inst.WHO)) inst.WHO[k] = { who: '已註銷的帳號', mark: '?', color: '#8A92B0', ink: '#fff', job: '', tag: '' }; }); });
      if (dirty) {
        inst.setData(function (x) {
          return Object.assign({}, x, {
            posts: x.posts.filter(function (p) { return !gone(p.by); }).map(function (p) {
              return Object.assign({}, p, { likes: p.likes.filter(function (k) { return !gone(k); }), comments: p.comments.filter(function (c) { return !gone(c.by) && !gone(c.to); }) });
            }),
            notes: (x.notes || []).filter(function (n) { return !gone(n.by); })
          });
        });
      }
      if (/^alt_/.test(String(inst.state.filter || '')) && !keys[inst.state.filter]) inst.setState({ filter: 'all' });
      else inst.setState({});
    }

    // ---------- 小號發動態 ----------
    function insert(a, text, at) {
      var id = inst.nid(), k = A.key(a);
      var p = { id: id, by: k, at: at || Date.now(), t: 'text', text: text, imgs: [], auto: true, likes: [], comments: [], hide: [], seen: [] };
      const x=inst.state.data;
      if (!inst.storeMoments({...x,seq:Math.max(x.seq,id),posts:inst.retainFeed([p,...x.posts],x,160)})) return null;
      A.log(a.id, 'moments', text);
      var el = document.getElementById('mfeed');
      if (el && el.scrollTop > 260) { inst.setState({ fresh: { by: k } }); setTimeout(function () { inst.setState({ fresh: null }); }, 7000); }
      return p;
    }
    function drain() {
      if (!active || !sameOwner()) return;
      var done = A.takeQueue(function (batch) {
        var data = inst.state.data, seq = data.seq || 0, add = [];
        var seen = new Set(data.posts.map(function (p) { return p.altQueueId; }));
        var alts = new Map(A.all().map(function (a) { return [a.id, a]; }));
        batch.forEach(function (item) {
          var a = alts.get(item.alt);
          if (!a || seen.has(item.id)) return;
          var id = inst.nid();
          seq = Math.max(seq,id);
          seen.add(item.id);
          add.push({id:id, by:A.key(a), altQueueId:item.id, at:Math.min(Date.now(),item.at || Date.now()),
            t:'text', text:item.text, imgs:[], auto:true, likes:[], comments:[], hide:[], seen:[]});
        });
        if (!add.length) return true;
        var posts = inst.retainFeed(add.reverse().concat(data.posts), data, 160);
        return inst.storeMoments(Object.assign({}, data, {seq:seq, posts:posts}));
      });
      // A large backlog should finish without requiring another page visit.
      // A failed write returns no receipts and waits for the next user retry.
      if (done.length === 50) {
        clearTimeout(nextBatch);
        nextBatch = setTimeout(drain, 100);
      }
    }
    function lastAt(a) { var l = (a.log || []).filter(function (x) { return x.k === 'moments'; })[0]; return l ? l.at : 0; }
    function dueAlt() {
      var now = Date.now();
      var c = A.all().filter(on).filter(function (a) {
        var last = lastAt(a);
        if (!last) return now - (a.at || 0) > 90000;   // 剛開的小號：一兩分鐘後就會發第一則
        return now - last > GAP[a.freq] * 3600000 * (0.8 + ((a.id.charCodeAt(0) + Math.floor(now / 3600000)) % 5) / 10);
      });
      return c.length ? c[Math.floor(Math.random() * c.length)] : null;
    }
    function tick() {
      if (!active || !sameOwner()) return;
      drain();
      if (!automatic() || busy || document.hidden || Date.now() < backoff || Date.now() - lastGen < 3 * 60000) return;
      var a = dueAlt();
      if (!a) { if (Math.random() < 0.12) visit(); return; }
      const guard=A.automaticPost(a,automatic);
      busy = true; lastGen = Date.now();
      A.loadChars().then(function () {
        var next = automatic() && A.get(a.id);
        if (on(next) && guard.allowed()) return A.writePost(next,undefined,guard);
      }).then(function (t) {
        busy = false;
        var next = t && sameOwner() && A.get(a.id);
        if (next && guard.allowed()) insert(next, t);
      }, function (e) { busy = false; if (guard.allowed()) aiErr(e); });
    }

    // ---------- 小號看你的動態：偶爾按讚、偶爾留言 ----------
    function mine(p) { return p && p.by === 'me' && p.vis !== 2 && (p.hide || []).indexOf('me') < 0; }
    function comment(a, p, delay, guard) {
      if (!guard.allowed() || !inst.post(p.id)) return;
      var k = A.key(a);
      A.writeComment(a, p.text || '（一則有照片的動態）',undefined,false,guard).then(function (t) {
        if (!guard.allowed() || !inst.post(p.id)) return;
        inst.say(p.id,k,t,null,true,delay || 1400,guard.allowed);
        A.log(a.id, 'cmt', t);
      }, function (e) { if (guard.allowed()) aiErr(e); });
    }
    function visit() {
      var d = inst.state.data, now = Date.now(), alts = A.all().filter(on);
      var ps = d.posts.filter(function (p) { return mine(p) && now - p.at < 3 * 86400000; });
      if (!alts.length || !ps.length) return;
      var a = alts[Math.floor(Math.random() * alts.length)], p = ps[Math.floor(Math.random() * ps.length)], k = A.key(a);
      if (p.likes.indexOf(k) < 0) inst.react(p.id, k, '', null, true);
    }
    var origReact = inst.reactToMine;
    if (typeof origReact === 'function') {
      inst.reactToMine = function (p) {
        var r = origReact.apply(this, arguments);
        if (!automatic()) return r;
        try {
          var alts = A.all().filter(on).sort(function () { return Math.random() - 0.5; });
          if (!mine(p) || !alts.length) return r;
          var talk = Date.now() >= backoff && Math.random() < 0.45 ? alts[0] : null;   // 最多一個小號留言
          alts.forEach(function (a, i) {
            const guard=A.automaticPost(a,automatic);
            var k = A.key(a), wait = 6000 + Math.random() * 20000 + i * 4000;
            if (a === talk || Math.random() < 0.35) setTimeout(function () { if (guard.allowed() && inst.post(p.id)) inst.react(p.id, k, '', null, true); }, wait);
            if (a === talk) setTimeout(function () { comment(a, p, 1600, guard); }, wait + 2500);
          });
        } catch (e) { /* 略過 */ }
        return r;
      };
    }

    // ---------- 你回覆小號：小號用 AI 回你（不套內建的罐頭台詞） ----------
    var origSend = inst.sendRt;
    if (typeof origSend === 'function') {
      inst.sendRt = function () {
        var s = inst.state, r = s.reply, text = String(s.rtext || '').trim(), post = r && inst.post(r.id);
        var back = r && post ? (r.to && r.to !== 'me' ? r.to : (post.by !== 'me' ? post.by : null)) : null, a = A.byKey(back);
        if (!r || !text || !post || !a) return origSend.apply(this, arguments);
        inst.setState({ reply: null, rtext: '', rcur: 0, emo: false, kbT: '', kb: Object.assign({}, s.kb, { on: false, panel: '' }) });
        inst.patch(r.id, function (p) { return { comments: p.comments.concat([{ by: 'me', to: r.to, text: text }]) }; });
        if (typeof inst.foot === 'function') inst.foot('cm', r.id);
        if (post.hide.indexOf(back) >= 0 || s.data.muted[back]) return;
        var own = post.by === back;
        A.writeComment(a, post.text || '', text, own).then(function (t) {
          if (!sameOwner() || !A.get(a.id) || !inst.post(r.id)) return;
          inst.say(r.id, back, t, 'me', true, 900);
          A.log(a.id, 'cmt', t);
        }, function (e) { aiErr(e); });
      };
    }

    // ---------- 小號的朋友圈：「這是誰的小號？」 ----------
    function openAlt(a) {
      try { sessionStorage.setItem('warmth.alts.open', JSON.stringify({ alt: a.id, t: Date.now() })); } catch (e) { /* 略過 */ }
      W.go('Alts.html');
    }
    function chip() {
      var k = String(inst.state.filter || ''), a = A.byKey(k), sec = document.querySelector('section.pc[aria-label$=" 的朋友圈"]');
      var old = document.getElementById('altchip');
      if (!a || !sec) { if (old) old.remove(); return; }
      if (old && old.dataset.k === k && sec.contains(old)) return;
      if (old) old.remove();
      var b = document.createElement('button');
      b.id = 'altchip'; b.type = 'button'; b.dataset.k = k;
      b.setAttribute('style', 'display:flex;align-items:center;justify-content:center;gap:8px;width:calc(100% - 32px);margin:10px 16px 4px;height:44px;border-radius:16px;font-size:13.5px;font-weight:700;color:inherit;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.14);cursor:pointer');
      b.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/></svg><span></span>';
      b.querySelector('span').textContent = a.caught ? '已經認出來了 · 看小號資料' : '這是誰的小號？';
      b.addEventListener('click', function () { openAlt(A.get(a.id) || a); });
      sec.appendChild(b);
    }

    // Use the list already fetched by the feed. An idle, preloaded timeline
    // must not claim a pending post before anyone has opened it.
    inst.__updateAltNames = function (list) {
      names = new Map(list.map(function (c) { return [c.id, {name:c.name}]; }));
      if (active && A.all().some(function (a) { return a.caught; })) reg();
    };
    var root = document.querySelector('[data-wos-root]') || document.body;
    var ct, first, periodic, update, nextBatch;
    var observer = new MutationObserver(function () {
      clearTimeout(ct);
      if (active) ct = setTimeout(chip, 150);
    });
    function storage(e) {
      if (!e.key || e.key.indexOf(A.KEY) < 0) return;
      clearTimeout(update);
      update = setTimeout(function () {
        if (active && sameOwner()) { drain(); reg(); }
      }, 60);
    }
    W.onVisibility(function (visible) {
      active = visible;
      if (!visible) {
        clearTimeout(ct); clearTimeout(update); clearTimeout(nextBatch); clearTimeout(first); clearInterval(periodic);
        observer.disconnect();
        window.removeEventListener('storage', storage);
        return;
      }
      window.addEventListener('storage', storage);
      observer.observe(root, {childList:true,subtree:true});
      drain();
      reg();
      chip();
      first = setTimeout(tick, 8000);
      periodic = setInterval(tick, 60000);
    });
  });
})();
