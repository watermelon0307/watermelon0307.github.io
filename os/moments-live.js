/* 朋友圈（os/Moments.dc.html）接上 App 裡真的角色
 *
 * 設計稿寫死了七位示範好友（沈硯、江逾白、顧聞舟、玄、喬安、媽媽、林主任，WHO／NPCS）。連上 App（WOS.live）之後：
 * - 好友名單＝App 裡的角色（官方角色＋自己建立的，不含路人 NPC）。刪掉的角色、帳號裡沒有的示範好友，
 *   連同 TA 們的動態、留言、按讚、通知、分組成員、「誰會發動態」的設定一起拿掉。一位角色都沒有：名單就是空的，不放示範好友。
 * - 名字和設計稿內建的五位相同（同一位官方角色）：沿用設計稿寫好的台詞與自主動態；其他角色沒有罐頭台詞，
 *   動態和留言都來自頁內後端（/api/feed：角色照自己的人設、用你的 AI 寫的朋友圈）。
 * - 你發的公開動態也送一份到後端（/api/posts），角色會照人設來留言；你在角色動態底下留言，TA 也會回你。
 *   按讚、留言、刪除都同步到後端那一份。
 * 小號（alt_*，os/alts-moments.js）不在這裡管。
 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__momentsLive || !window.WarmthMomentsFeed) return;

  const {slotKey}=window.WarmthMomentsFeed;
  var DEMO = ['yan', 'bai', 'zhou', 'xuan', 'qiao', 'mom', 'boss'];
  function lastChar(name) { var a = Array.from(String(name || '？')); return a[a.length - 1] || '？'; }
  function hashHue(str) { var h = 0; str = String(str || ''); for (var i = 0; i < str.length; i++) h = (h * 31 + str.charCodeAt(i)) >>> 0; return h % 360; }
  function hsl(h, s, l) { return 'hsl(' + h + ' ' + s + '% ' + l + '%)'; }

  W.adapt('Moments', function (inst) {
    if (!W.live || !inst || !inst.WHO || !Array.isArray(inst.NPCS) || typeof inst.setData !== 'function' || inst.__live) return;
    inst.__live = true;
    var TPLW = {};   // 設計稿內建角色原本的樣子（名字對上的官方角色沿用）
    DEMO.forEach(function (k) { if (inst.WHO[k]) TPLW[k] = Object.assign({}, inst.WHO[k]); });
    var keyOf = {}, idOf = {}, real = {}, custom = {}, loaded = false, needsRoster = true;
    // Resolve frames from the same authorized roster as the visible feed.
    // Ambiguous names must not pick someone else's portrait decoration.
    var frameIds = new Map();
    inst.__momentActorId = k => real[k] === 1 ? idOf[k] : null;
    inst.__momentFrameId = function (name) {
      return active && W.isCurrentProfile() && frameIds.get(name) || null;
    };
    function framesChanged() {
      frameIds.clear();
      if (!active || !W.isCurrentProfile()) return;
      inst.NPCS.forEach(function (key) {
        var name = base[key]?.who;
        if (name && idOf[key]) frameIds.set(name, frameIds.has(name) ? null : idOf[key]);
      });
      inst.__momentFramesChanged?.();
    }

    // 找不到人時給一個名字，畫面不會因為某個欄位還沒清乾淨就出錯
    var GHOST = { who: '已刪除的角色', mark: '?', color: '#8A92B0', ink: '#ffffff', job: '', tag: '' };
    var base = inst.WHO;
    inst.WHO = new Proxy(base, { get: function (t, k) { return k in t || typeof k !== 'string' ? t[k] : (/^(c[\w]+|yan|bai|zhou|xuan|qiao|mom|boss)$/.test(k) ? GHOST : undefined); } });
    // 還沒拿到角色名單之前：先不顯示示範好友
    inst.NPCS = [];
    inst.__autoAllowed = k => {
      const feed=inst.background?.();
      return !!idOf[k] && feed?.canPostAs?.(idOf[k])!==false;
    };

    // A preference arriving from another window must not resurrect demo
    // contacts or profiles already removed from this account.
    inst.__livePreferences=per=>loaded ? Object.fromEntries(Object.entries(per).filter(([k])=>!isGone(k))) : {...per};
    function isGone(k) { return !!k && k !== 'me' && !/^alt_/.test(String(k)) && !real[k]; }

    // Do not put ephemeral blob URLs into posts or the roster. The shared
    // bridge resolves mounted backgrounds and releases the upload on eviction.
    function avatar(ch, item) {
      var src=typeof ch.avatar === 'string' ? ch.avatar.trim() : '';
      var up=/^(?:https?:\/\/[^/]+)?(\/uploads\/[\w.-]+)$/.exec(src);
      if (up) {
        var fill=W.uploadFill?.(up[1],true);
        if (fill) item.color=fill+' '+item.color;
      } else if (/^data:image\/(?:png|webp|gif|jpeg);base64,[A-Za-z0-9+/=]+$/i.test(src)) {
        item.color='url("'+src+'") center / cover no-repeat';
        item.mark='';
        item.pic=src;
      } else if (/^(?:https?:\/\/|blob:)/.test(src) && !/\.svg(?:[?#]|$)/i.test(src)) item.pic=src;
    }
    function imgOf(u) {
      u = String(u || '');
      if (/^(https:\/\/|data:image\/|blob:)/.test(u)) return { url: u };
      if (/^\/uploads\/[\w.-]+$/.test(u)) return {k:'night',up:u};
      return null;
    }
    var origBg = inst.imgBg;
    inst.imgBg = function (im) {
      return (im?.up && W.uploadFill?.(im.up,false)) || origBg.call(inst, im);
    };
    var origFace = inst.face;
    inst.face = function (k) { var f = origFace.call(inst, k), w = base[k]; if (w && w.pic) f.pic = w.pic; return f; };

    // ---------- 好友名單 ----------
    function applyChars(list) {
      var chars = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; });
      var keys = [];
      real = {}; custom = {}; keyOf = {}; idOf = {};
      chars.forEach(function (ch, i) {
        var k = slotKey(ch);
        if (real[k]) return;
        real[k] = 1; keys.push(k); keyOf[ch.id] = k; idOf[k] = ch.id;
        var d = ch.data || {}, job = String(d.occupation || d.relation || '').slice(0, 20);
        if (TPLW[k]) base[k] = Object.assign({}, TPLW[k], { who: ch.name });
        else {
          custom[k] = 1;
          var h = hashHue(ch.name + ch.id);
          base[k] = { who: ch.name, mark: lastChar(ch.name), color: hsl(h, 34, 62), ink: hsl(h, 40, 14), job: job || '好友', tag: String(d.persona || '').split(/[。\n]/)[0].slice(0, 22) };
        }
        avatar(ch, base[k]);
      });
      Object.keys(base).forEach(function (k) { if (isGone(k)) delete base[k]; });
      inst.NPCS = keys;
      inst.resolveGroups?.();
      framesChanged();
      prune();
    }
    // 設計稿一開始塞的示範動態（編號 50 以內、不是從後端來的，seed() 寫的）：連上 App 之後不是真的，連自己名下那幾則也拿掉
    function isSeed(p) { return p && !p.srv && typeof p.id === 'number' && p.id <= 50; }
    function prune() {
      var d = inst.state.data, keep = function (k) { return !isGone(k); };
      var dirty = d.posts.some(function (p) { return isSeed(p) || isGone(p.by) || p.likes.some(isGone) || p.seen.some(isGone) || p.hide.some(isGone) || p.comments.some(function (c) { return isGone(c.by) || isGone(c.to); }); })
        || (d.notes || []).some(function (n) { return isGone(n.by) || (typeof n.post === 'number' && n.post <= 50); }) || (d.groups || []).some(function (g) { return (g.mem || []).some(isGone); })
        || Object.keys((d.cfg && d.cfg.per) || {}).some(isGone) || Object.keys(d.muted || {}).some(isGone);
      if (dirty) {
        inst.setData(function (x) {
          var per = Object.assign({}, (x.cfg && x.cfg.per) || {}), muted = Object.assign({}, x.muted || {});
          Object.keys(per).forEach(function (k) { if (isGone(k)) delete per[k]; });
          Object.keys(muted).forEach(function (k) { if (isGone(k)) delete muted[k]; });
          var alive = {}; x.posts.forEach(function (p) { if (!isGone(p.by) && !isSeed(p)) alive[p.id] = 1; });
          var notes = (x.notes || []).filter(function (n) { return !isGone(n.by) && (n.post == null || alive[n.post]); });
          return Object.assign({}, x, {
            posts: x.posts.filter(function (p) { return !isGone(p.by) && !isSeed(p); }).map(function (p) {
              var o = Object.assign({}, p, { likes: p.likes.filter(keep), seen: p.seen.filter(keep), hide: p.hide.filter(keep), comments: p.comments.filter(function (c) { return !isGone(c.by) && !isGone(c.to); }) });
              if (Array.isArray(o.men)) o.men = o.men.filter(keep);
              if (o.poll && Array.isArray(o.poll.o)) o.poll = Object.assign({}, o.poll, { o: o.poll.o.map(function (v) { return Object.assign({}, v, { v: (v.v || []).filter(keep) }); }) });
              if (o.qa && Array.isArray(o.qa.qs)) o.qa = Object.assign({}, o.qa, { qs: o.qa.qs.filter(function (q) { return !isGone(q.by); }) });
              return o;
            }),
            notes: notes,
            unread: Math.min(x.unread || 0, notes.length),
            groups: (x.groups || []).map(function (g) { return Object.assign({}, g, { mem: (g.mem || []).filter(keep) }); }),
            muted: muted,
            cfg: Object.assign({}, x.cfg, { per: per })
          });
        });
      }
      var s = inst.state, st = {};
      if (isGone(s.filter)) st.filter = 'all';
      if (s.story && isGone(s.story.by)) st.story = null;
      if (s.fresh && isGone(s.fresh.by)) st.fresh = null;
      inst.setState(st);
    }

    // ---------- 後端的朋友圈（角色照人設寫的） ----------
    function byOf(type, id) { return type === 'user' ? 'me' : (type === 'character' ? keyOf[id] || null : null); }
    function mapComments(list) {
      var cmap = {};
      (list || []).forEach(function (c) { cmap[c.id] = c; });
      return (list || []).map(function (c) {
        var by = byOf(c.authorType, c.authorId); if (!by) return null;
        var to = c.replyTo && cmap[c.replyTo] ? byOf(cmap[c.replyTo].authorType, cmap[c.replyTo].authorId) : null;
        return { by: by, to: to && to !== by ? to : null, text: String(c.content || '').slice(0, 500), sid: c.id, at: c.createdAt };
      }).filter(Boolean);
    }
    var lastSync = 0, active = false, generation = 0, controller;
    var reading = null, loading = null, refreshing = null;
    function cancelReads() {
      generation++;
      if (controller) controller.abort();
      controller = reading = loading = refreshing = null;
    }
    function current(id) { return active && generation === id && W.isCurrentProfile(); }
    // Only visible, current reads may publish status. A failed roster must
    // be retried before any posts are mapped to character IDs.
    var stage = inst.state.feedRead;
    function setStatus(id, next) {
      if (stage === next || !current(id)) return;
      stage = next;
      inst.setState({feedRead:next});
    }
    inst.retryFeed = function () {
      if (!active || !W.isCurrentProfile()) return;
      return loading || reading || (needsRoster ? load() : sync());
    };
    function sync() {
      if (!active) return Promise.resolve(null);
      if (needsRoster) return loading || load();
      if (reading) return reading;
      var id = generation;
      if (stage === 'failed') setStatus(id, 'pending');
      var job = W.api('/api/feed', {signal:controller?.signal}).then(function (feed) {
        if (!current(id)) return null;
        if (!Array.isArray(feed)) throw new Error('動態資料格式錯誤');
        var d = inst.state.data, bySrv = {}, add = [], upd = {}, notes = [], since = d.feedAt || 0, seen = d.srvGone || {};
        d.posts.forEach(function (p) { if (p.srv) bySrv[p.srv] = p; });
        feed.forEach(function (fp) {
          if (!fp || !fp.id) return;
          var have = bySrv[fp.id], cms = mapComments(fp.comments);
          if (have) {
            var known = {}; have.comments.forEach(function (c) { if (c.sid) known[c.sid] = 1; });
            var fresh = cms.filter(function (c) { return !known[c.sid]; });
            // 自己剛在這裡留的言，後端那份也回來了：換成有編號的那則，不要重複
            var mine = have.comments.filter(function (c) { return c.by === 'me' && !c.sid; });
            fresh = fresh.filter(function (c) {
              if (c.by !== 'me') return true;
              var j = mine.findIndex(function (m) { return m.text === c.text; });
              if (j >= 0) { mine[j].sid = c.sid; mine.splice(j, 1); return false; }
              return true;
            });
            if (fresh.length) {
              upd[have.id] = fresh;
              fresh.forEach(function (c) { if (c.by !== 'me' && c.at > since) notes.push({ by: c.by, text: (c.to ? '回覆 ' + inst.WHO[c.to].who + '：' : '') + c.text, post: have.id, rel: have.by === 'me' || c.to === 'me' }); });
            }
            return;
          }
          if (fp.authorType !== 'character' || seen[fp.id]) return;
          var by = keyOf[fp.authorId]; if (!by) return;
          // 「誰會發動態」裡關掉的角色不放進來
          var cf = d.cfg || {}; if (cf.mode === 1 && cf.per && cf.per[by] && cf.per[by].on === false) return;
          var imgs = (fp.images || []).map(imgOf).filter(Boolean).slice(0, 9);
          add.push({ id: 0, srv: fp.id, by: by, at: fp.createdAt || Date.now(), t: imgs.length ? 'img' : 'text', text: String(fp.content || '').slice(0, 2000), imgs: imgs, auto: true,
            likes: (fp.likes || []).indexOf('user') >= 0 ? ['me'] : [], comments: cms, hide: [], seen: [] });
        });
        if (!add.length && !Object.keys(upd).length) { if (!d.feedAt) inst.setData(function (x) { return Object.assign({}, x, { feedAt: Date.now() }); }); return 0; }
        add.forEach(function (p) { p.id = inst.nid(); });
        inst.setData(function (x) {
          var posts = x.posts.map(function (p) {
            var f = upd[p.id];
            if (!f) return p;
            // mine 已經在上面換上 sid（同一個物件），這裡只補新的
            return Object.assign({}, p, { comments: p.comments.concat(f.map(function (c) { return { by: c.by, to: c.to, text: c.text, sid: c.sid }; })) });
          });
          posts = add.map(function (p) { return Object.assign({}, p, { comments: p.comments.map(function (c) { return { by: c.by, to: c.to, text: c.text, sid: c.sid }; }) }); }).concat(posts)
            .sort(function (a, b) { return (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.at - a.at; });
          posts = inst.retainFeed(posts, x, 200);
          var nn = notes.map(function (n) { return Object.assign({ id: inst.nid(), at: Date.now() }, n); });
          return Object.assign({}, x, { seq: Math.max(x.seq, inst._seq || 0), posts: posts, feedAt: Date.now(),
            notes: nn.concat(x.notes || []).slice(0, 120), unread: (x.unread || 0) + nn.length });
        });
        if (add.length && lastSync) {
          var el = document.getElementById('mfeed');
          if (el && el.scrollTop > 260) inst.setState({ fresh: { by: add[0].by } });
        }
        return add.length + Object.keys(upd).length * 0.001;
      }).then(function (n) {
        if (!current(id)) return null;
        lastSync = Date.now();
        setStatus(id, '');
        return n || 0;
      }, function (e) {
        if (current(id)) {
          setStatus(id, 'failed');
          console.warn('[moments-live] feed', e);
        }
        return null;
      }).finally(function () { if (reading === job) reading = null; });
      reading = job;
      return job;
    }

    // ---------- 你的動作同步到後端 ----------
    function srvOf(id) { var p = inst.post(id); return p && (p.by !== 'me' || window.WarmthMomentsFeed.publicPost(p)) ? p.srv : null; }
    var react = inst.react;
    inst.react = function (id, by, text, to) {
      if (!inst.currentMoments() || (loaded && (isGone(by) || isGone(to)))) return;
      return react.apply(inst, arguments);
    };
    var origReact = inst.reactToMine;
    inst.reactToMine = function (p) {
      // 有罐頭台詞的（設計稿內建的官方角色）照原本的；其他角色只先「看到」，留言等後端照人設寫
      var all = inst.NPCS;
      inst.NPCS = all.filter(function (k) { return !custom[k]; });
      try { origReact.call(inst, p); } finally { inst.NPCS = all; }
      var see = all.filter(function (k) { return custom[k] && inst.canRespond(p,k); });
      if (!see.length) return;
      inst.later(1200, function () { inst.recordViews(p.id, see); });
      // 一兩位先按個讚（按讚不用台詞）
      see.slice().sort(function () { return Math.random() - 0.5; }).slice(0, Math.min(2, see.length)).forEach(function (k, i) {
        inst.later(2600 + i * 2200 + Math.random() * 1800, function () { inst.react(p.id, k, '', null, true); });
      });
    };
    // 沒有罐頭台詞的角色不講示範台詞（回你的留言由後端寫）
    var origSay = inst.say;
    inst.say = function (id, by) { if (custom[by]) return; return origSay.apply(inst, arguments); };
    var origLike = inst.like;
    inst.like = function (id) {
      if (!inst.confirmMoments()) return false;
      var srv = srvOf(id);
      origLike.apply(inst, arguments);
      if (srv) W.api('/api/posts/' + encodeURIComponent(srv) + '/like', { body: {} }).catch(function () {});
    };
    var origDbl = inst.dbl;
    inst.dbl = function (id) {
      if (!inst.confirmMoments()) return false;
      var srv = srvOf(id), had = (inst.post(id) || { likes: [] }).likes.indexOf('me') >= 0;
      origDbl.apply(inst, arguments);
      if (srv && !had) W.api('/api/posts/' + encodeURIComponent(srv) + '/like', { body: {} }).catch(function () {});
    };
    var origSend = inst.sendRt;
    inst.sendRt = function () {
      if (!inst.confirmMoments()) return;
      if (inst.state.reply?.stale) { inst.flash('動態已變更，請重新選擇要回覆的內容'); return; }
      var s = inst.state, r = s.reply, text = String(s.rtext || '').trim(), post = r && inst.post(r.id);
      var srv = post && srvOf(post.id), replyTo = null;
      if (srv && r.to && r.to !== 'me') {
        // 回覆某一則角色的留言：找 TA 最後一則有編號的留言
        for (var i = post.comments.length - 1; i >= 0; i--) { var c = post.comments[i]; if (c.by === r.to && c.sid) { replyTo = c.sid; break; } }
      }
      origSend.apply(inst, arguments);
      if (srv && text) W.api('/api/posts/' + encodeURIComponent(srv) + '/comments', { body: { content: text.slice(0, 500), replyTo: replyTo } }).catch(function (e) { console.warn('[moments-live] comment', e); });
    };
    var origDel = inst.delPost;
    inst.delPost = function (id) {
      if (!inst.confirmMoments()) return false;
      var p = inst.post(id), srv = p && p.srv;
      if (origDel.apply(inst, arguments) === false) return;
      if (!srv || p.by === 'me') return;
      // 角色的動態：後端不能刪別人的，記下來，下次同步不再拉回來
      inst.setData(function (x) { var g = Object.assign({}, x.srvGone || {}); g[srv] = 1; var ks = Object.keys(g); if (ks.length > 300) ks.slice(0, ks.length - 300).forEach(function (k) { delete g[k]; }); return Object.assign({}, x, { srvGone: g }); });
    };
    var origRefresh = inst.refresh;
    inst.refresh = function () {
      // 下拉更新：先看後端有沒有角色新寫的，沒有才輪到設計稿內建角色的自主動態
      if (!active || refreshing) return refreshing;
      var task = inst.retryFeed();
      if (!task) return;
      var id = generation;
      var job = task.then(function (n) {
        if (!current(id)) return;
        if (n == null) { inst.setState({ pull:0 }); inst.flash('暫時無法更新動態，請再試一次'); return; }
        if (n > 0) { inst.setState({ pull: 0 }); inst.flash(n >= 1 ? '有新動態' : '有新留言'); var el = document.getElementById('mfeed'); if (el) el.scrollTo({ top: 0, behavior: 'smooth' }); }
        else origRefresh.call(inst);
      }).finally(function () { if (refreshing === job) refreshing = null; });
      refreshing = job;
      return job;
    };

    // ---------- 載入、之後的更新 ----------
    var t = null, iv = null, rosterChanged = false, eventId = 0;
    function later(roster) {
      clearTimeout(t);
      if (!active) return;
      if (roster) rosterChanged = true;
      var event = ++eventId;
      t = setTimeout(function () {
        if (!active || event !== eventId) return;
        if (rosterChanged || !loaded) {
          rosterChanged = false;
          load();
          return;
        }
        // Likes, comments and new posts do not invalidate every portrait.
        // A notification while a pull is in flight may contain newer data.
        // Read once after that pull, without aborting the user's gesture.
        var id = generation, pending = loading || reading;
        function update() { if (event === eventId && current(id)) sync(); }
        if (pending) pending.then(update);
        else update();
      }, 600);
    }
    function load() {
      if (!active) return;
      cancelReads();
      var id = generation;
      needsRoster = true;
      if (stage === 'failed') setStatus(id, 'pending');
      controller = new AbortController();
      var job = W.api('/api/characters', {signal:controller.signal}).then(function (list) {
        if (!current(id)) return null;
        if (!Array.isArray(list)) throw new Error('角色資料格式錯誤');
        applyChars(list); loaded = true; needsRoster = false;
        inst.__updateAltNames?.(list);
        return sync();
      }).catch(function (e) {
        if (current(id)) {
          console.warn('[moments-live] characters', e);
          setStatus(id, 'failed');
        }
        return null;
      }).finally(function () { if (loading === job) loading = null; });
      loading = job;
      return job;
    }
    function characterGone(event) {
      var id = event.detail && event.detail.id, key = keyOf[id];
      cancelReads();
      if (key && loaded) {
        delete keyOf[id]; delete idOf[key]; delete real[key]; delete custom[key]; delete base[key];
        inst.NPCS = inst.NPCS.filter(function (k) { return k !== key; });
        framesChanged();
        // A stale view may still have this key after a pin/order change.
        // The shell checked the current owner before removing the role.
        if (event.detail.ownsSlot !== false) prune();
      }
      later(true);
    }
    // Character removal is immediate even for a parked document. Listen
    // on the top-level shell, including when the feed is nested inside chat.
    W.listenHost('yw-char-gone', characterGone);
    W.on(function (ev) {
      if (!ev || !active) return;
      // An asynchronous notification can arrive after a reveal has already
      // observed that insert. Edits/deletions still invalidate the roster.
      if (ev.type === 'refresh' && ev.scope === 'characters' && ev.createdId && keyOf[ev.createdId]) return;
      if (ev.type === 'feed') later(false);
      if (ev.type === 'refresh' && (ev.scope === 'all' || ev.scope === 'characters')) later(true);
    });
    W.onVisibility(function (visible) {
      active = visible;
      eventId++;
      rosterChanged = false;
      clearTimeout(t);
      clearInterval(iv);
      if (!visible) {
        frameIds.clear();
        cancelReads();
        if (inst.state.pull) inst.setState({pull:0});
        return;
      }
      // A covered page may have missed changes. Refresh once on actual reveal.
      load();
      iv = setInterval(function () {
        if (active && !loading && !reading && Date.now() - lastSync > 90000) sync();
      }, 30000);
    });
  });
  window.__momentsLive = true;
  window.__momentsReadStatus = true;
})();
