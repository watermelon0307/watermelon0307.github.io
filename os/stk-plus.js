/* 聊天室表情包加強（WARMTH OS · 聊天）
   - 「我的」：自己上傳的表情包（可以一次選很多張），存在這台裝置的資料庫（跟聊天記錄一起，也會寫進「備份到檔案」），
     支援 GIF、PNG、WebP、JPG：動圖（GIF、動態 WebP、APNG）照原檔保留動畫（3MB 以內），透明的 PNG／WebP 保留透明，太大才縮成 320px
   - 分類（像「呆貓 1」「小貓阿登」）：面板上一排有封面的分頁；可以新增、改名、換封面、排順序、刪除（表情包移到「未分類」或一起刪），
     上傳時直接放進某個分類、整理時多選搬到別的分類、整包只給某個角色用（後端 sticker_cats、stickers_ai.cat_id）
   - 角色會用：上傳的表情包＋內建表情包都放進角色的表情包庫（共用給所有角色），TA 聊天時看語意挑一張丟給你
   - 整理：改名字、寫「什麼時候用」、讓某張 TA 不用、刪除；沒名字的可以讓 AI 看圖幫忙取名
   - 上傳前用最上層的 os/see.js（WarmthSee.prep）轉檔：保留透明、拿掉 EXIF、認得 HEIC（解不開時講真話）
   - 角色多常主動丟表情包：不丟／很少／剛好／常常（後端 stickers_freq）
   需要 adapters.js 的真資料（inst.__live）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__stkPlus) return;
  window.__stkPlus = true;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.stkPanelVals !== 'function' || inst.__stkp) return;
    var root = W.root();
    if (!root) return;
    inst.__stkp = true;
    var host = W.host;
    var LS = null;
    try { LS = window.localStorage; } catch (e) { LS = null; }
    var REDUCE = false;
    try { REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { REDUCE = false; }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function cssURL(u) { return 'url("' + String(u || '').replace(/["\\\n\r]/g, function (c) { return encodeURIComponent(c); }) + '")'; }
    function live() { return inst.__live || null; }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function lsGet(k, d) { try { var v = JSON.parse(LS.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
    function anyChar() { var L = live(); if (!L || !L.charOf) return null; var ks = Object.keys(L.charOf); for (var i = 0; i < ks.length; i++) { var c = L.charOf[ks[i]]; if (c && c.id) return c.id; } return null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    var BUILTIN = /\/assets\/stk\/(s\d{3})\.webp(\?|$)/;
    var TOP = null;
    try { TOP = window.top && window.top.FormData ? window.top : window; } catch (e) { TOP = window; }

    // ---------- 圖片：/uploads/ 在外殼的記憶體裡，要先拿回來變成 blob 網址 ----------
    // 管理、分類、預覽及聊天室共用同一個檢視範圍。只把真正可見的圖片交給瀏覽器解碼。
    var thumbFill='var(--stk-image,none)';
    function thumb(src) {
      return '<i data-stk-src="'+esc(src || '')+'" style="background-image:'+thumbFill+'"></i>';
    }
    // Keep the full logical list for search and category ordering. The host
    // owns its buttons so a scroll never updates the Main React component.
    var ranges=null, mounted=null, nextRange=0;
    function windowItems(v,tab,q,mine,tools) {
      const before=tools || [], after=v.items, rows=mine || [];
      const count=before.length+rows.length+after.length;
      if (count<=160 || !lib.mine.length || !window.IntersectionObserver || !startThumbs) {
        ranges=null;
        if (mine) v.items=before.concat(rows.map(cellOf),after);
        return v;
      }
      if (!ranges || ranges.tab!==tab || ranges.q!==q || ranges.library!==lib ||
          ranges.stickers!==inst.state.stk || ranges.count!==count) {
        // A redraw of an open tray should not allocate a handler set for
        // each of thousands of stickers. Create only what the window shows.
        ranges={rev:++nextRange,count,tab,q,library:lib,stickers:inst.state.stk,
          item(i) {
            if (i<before.length) return before[i];
            const index=i-before.length;
            return index<rows.length ? cellOf(rows[index]) : after[index-rows.length];
          }};
      }
      v.items=[];
      v.range=ranges.rev;
      return v;
    }
    function unmountGrid() {
      if (!mounted) return;
      mounted.stop();
      mounted=null;
    }
    function mountGrid(host) {
      if (!host.isConnected) {
        if (mounted && mounted.host===host) unmountGrid();
        return;
      }
      var state=ranges, grid=host.closest('.stkg');
      if (!grid || !state || Number(host.dataset.stkRange)!==state.rev ||
          (mounted && mounted.host===host && mounted.state===state)) return;
      unmountGrid();
      var cols=5, stride=72, rowCount=Math.ceil(state.count/cols);
      host.style.gridRow='span '+rowCount;
      var restore=host.dataset.drawnRange===String(state.rev);
      var top=restore ? grid.scrollTop : 0;
      host.dataset.drawnRange=String(state.rev);
      host.replaceChildren();
      grid.scrollTop=top;
      function button(i) {
        var item=state.item(i), node=document.createElement('button'), icon=document.createElement('i');
        node.type='button';
        node.className='stkc';
        node.setAttribute('aria-label',item.aria);
        node.onclick=item.go;
        node.onpointerdown=item.down;
        node.onpointerup=node.onpointerleave=node.onpointercancel=item.up;
        icon.style.backgroundPosition=item.bp;
        if (item.bi) icon.style.backgroundImage=item.bi;
        if (item.bs) icon.style.backgroundSize=item.bs;
        if (item.src) icon.setAttribute('data-stk-src',item.src);
        node.appendChild(icon);
        return node;
      }
      var stop=cellWindow(grid,host,state.count,cols,stride,button,false);
      mounted={host:host,state:state,stop:function(){ stop(); clearTimeout(lpT); }};
    }

    // The send tray, manager and cover strip share one scrolling window.
    // Native scrolling drives it. Only the newly visible buttons are added.
    function cellWindow(grid,host,count,cols,stride,button,across) {
      const cells=new Map(), pad=3;
      let start=-1, end=-1, frame=0, resize, stopped=false;
      function draw(target) {
        const y=across ? grid.scrollLeft : grid.scrollTop;
        const span=(across ? grid.clientWidth : grid.clientHeight) || 320;
        const row=typeof target==='number' ? Math.floor(target/cols) : Math.floor(y/stride);
        const first=Math.min(Math.ceil(count/cols)-1,Math.max(0,row));
        const lo=Math.max(0,first-pad)*cols;
        const hi=Math.min(count,(first+Math.ceil(span/stride)+1+pad)*cols);
        if (lo===start && hi===end) return;
        start=lo; end=hi;
        let next=null;
        for (const [i,node] of cells) {
          if (i>=lo && i<hi) continue;
          if (node===document.activeElement) {
            if (i>=hi) next=node;
            continue;
          }
          node.remove();
          cells.delete(i);
        }
        for (let i=hi-1;i>=lo;i--) {
          let node=cells.get(i);
          if (!node) {
            node=button(i);
            node.dataset.position=String(i);
            if (across) node.style.gridColumn=String(i+1);
            else {
              node.style.gridColumn=String(i%cols+1);
              node.style.gridRow=String(Math.floor(i/cols)+1);
            }
            host.insertBefore(node,next);
            cells.set(i,node);
          }
          next=node;
        }
      }
      function key(e) {
        const index=Number(e.target.dataset.position);
        if (!Number.isInteger(index) || e.altKey || e.ctrlKey || e.metaKey) return;
        const dir={ArrowLeft:-1,ArrowRight:1,ArrowUp:-cols,ArrowDown:cols,Home:-index,End:count-1-index}[e.key];
        if (dir==null) return;
        e.preventDefault();
        e.stopPropagation();
        const pos=Math.min(count-1,Math.max(0,index+dir));
        if (pos<start || pos>=end) draw(pos);
        const node=cells.get(pos);
        node.focus({preventScroll:true});
        node.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});
      }
      function queue() {
        if (!frame && !stopped) frame=requestAnimationFrame(function () { frame=0; draw(); });
      }
      function suspend() {
        stopped=true;
        if (frame) cancelAnimationFrame(frame);
        frame=0;
        resize?.disconnect();
        grid.removeEventListener('scroll',queue);
        host.removeEventListener('keydown',key);
      }
      function resume() {
        stopped=false;
        grid.addEventListener('scroll',queue,{passive:true});
        host.addEventListener('keydown',key);
        resize?.observe(grid);
        draw();
      }
      if (window.ResizeObserver) resize=new ResizeObserver(queue);
      // The tray already unmounts when hidden. A sheet can remain open.
      let off;
      if (host.classList.contains('sp-rack')) off=W.onVisibility(on=>on ? resume() : suspend());
      else resume();
      return function () {
        off?.();
        suspend();
        cells.clear();
      };
    }

    var startThumbs=null;
    function watchThumbs() {
      if (startThumbs) return startThumbs();
      if (!window.MutationObserver || !W.onVisibility) return;
      var seen=new Map(), running=false, meter=null, attached=false;
      var query='[data-stk-src]';
      function unpaint(el,state) {
        if (!state.showing) return;
        if (state.cancel) state.cancel();
        state.cancel=null;
        state.showing=false;
        el.style.removeProperty('--stk-image');
        el.removeAttribute('data-stk-error');
      }
      function paint(el,state) {
        if (state.showing || !running || !el.isConnected) return;
        state.showing=true;
        function place(url) {
          if (!running || !state.showing || !el.isConnected || seen.get(el)!==state ||
              state.src!==el.getAttribute('data-stk-src')) return;
          if (url) el.style.setProperty('--stk-image',cssURL(url));
          else el.setAttribute('data-stk-error','');
        }
        if (/^\/uploads\//.test(state.src)) {
          state.cancel=W.watchUpload ? W.watchUpload(state.src,place) : null;
          if (!W.watchUpload) place('');
        } else place(state.src);
      }
      function observe(el) {
        var state=seen.get(el), src=el.getAttribute('data-stk-src');
        if (state) {
          if (state.src===src && el.isConnected) return;
          if (meter) meter.unobserve(el);
          unpaint(el,state);
          seen.delete(el);
        }
        if (!src || !el.isConnected || !running) return;
        state={src:src,showing:false};
        seen.set(el,state);
        if (meter) meter.observe(el);
        else paint(el,state);
      }
      function scan(el) {
        if (!el || el.nodeType!==1) return;
        if (el.hasAttribute('data-stk-range')) mountGrid(el);
        else if (el.firstElementChild) el.querySelectorAll('[data-stk-range]').forEach(mountGrid);
        if (el.matches(query)) observe(el);
        if (el.firstElementChild) el.querySelectorAll(query).forEach(observe);
      }
      var changes=new MutationObserver(function (records) {
        records.forEach(function (record) {
          if (record.attributeName==='data-stk-range') mountGrid(record.target);
          else if (record.type==='attributes') observe(record.target);
          else {
            if (seen.size || mounted) record.removedNodes.forEach(scan);
            record.addedNodes.forEach(scan);
          }
        });
        // Ordinary chat changes should cost nothing while the tray is closed.
        if (!seen.size && !mounted) {
          changes.disconnect();
          attached=false;
        }
      });
      startThumbs=function () {
        if (!running || attached) return;
        attached=true;
        changes.observe(root,{childList:true,subtree:true,attributes:true,attributeFilter:['data-stk-src','data-stk-range']});
        scan(root);
      };
      W.onVisibility(function (active) {
        running=active;
        if (!active) {
          changes.disconnect();
          attached=false;
          unmountGrid();
          if (meter) meter.disconnect();
          meter=null;
          seen.forEach(function (state,el) { unpaint(el,state); });
          seen.clear();
          return;
        }
        if (window.IntersectionObserver) {
          meter=new IntersectionObserver(function (entries,source) {
            if (source!==meter) return;
            entries.forEach(function (entry) {
              var el=entry.target,state=seen.get(el);
              if (!state) return;
              if (entry.isIntersecting && entry.intersectionRatio>0) paint(el,state);
              else unpaint(el,state);
            });
          },{threshold:[0,0.001]});
        }
        if (root.querySelector(query+', [data-stk-range]')) startThumbs();
      });
      startThumbs();
    }

    var bumpT = 0;
    function bump() { if (bumpT) return; bumpT = setTimeout(function () { bumpT = 0; refresh(); paintMgr(); paintCats(); }, 60); }

    // ---------- 表情包庫（後端 stickers_ai；共用的 character_id 是空的） ----------
    // mine：照最近用過排（「我的」分頁）；cats：分類（照玩家排的順序）；每一張有 catId（空的＝未分類）、characterId（空的＝所有角色共用）
    var lib = { mine: [], builtin: {}, off: {}, cats: [], loaded: false, limit: 0, hasCats: false }, loading = null, loadIssue = false;
    function load(force, compare) {
      if (loading && !force) return loading;
      var cid = anyChar();
      if (!cid || !W.isCurrentProfile()) return Promise.resolve(lib);
      var owner = W.draftOwner();
      var current = function () { return owner === W.draftOwner() && W.isCurrentProfile(); };
      var known = compare && !loadIssue && lib.loaded && lib.revision;
      loadIssue = false;
      // 新的 /api/sticker-lib 一次拿全部（每個角色的都在）＋分類；舊後端沒有的話照舊只拿共用＋這個角色的，沒有分類
      var request = W.api('/api/sticker-lib' + (known ? '?known='+encodeURIComponent(known) : '')).then(function (d) {
        if (known && d?.unchanged===true && d.revision===known) return null;
        if (!d || !Array.isArray(d.stickers)) throw new Error('invalid stickers');
        return { all: d.stickers, revision:d.revision, off: d.off || [], cats: Array.isArray(d.cats) ? d.cats : [], limit: d.limit || 0, hasCats: true, atomicEdit: d.atomicEdit === true, atomicCategory: d.atomicCategory === true };
      }).catch(function (error) {
        // A transport or module failure must not replace the last complete
        // catalog with a single character's list.
        if (error?.status !== 404 || !current() || request !== loading) throw error;
        return Promise.all([
          W.api('/api/characters/' + encodeURIComponent(cid) + '/stickers'),
          W.api('/api/stickers/off').catch(function () { return []; })
        ]).then(function (r) { var d = r[0] || {}; return { all: (d.shared || []).concat(d.own || []), off: r[1] || [], cats: [], limit: d.limit || 0, hasCats: false }; });
      }).then(function (r) {
        if (request !== loading) return loading || lib;  // 不讓較早的讀取蓋掉剛存好的名字
        if (!r || !current()) return lib;
        var mine = [], bi = {};
        r.all.forEach(function (s) { var m = BUILTIN.exec(s.url || ''); if (m) bi[m[1]] = s; else mine.push(s); });
        var off = {}; (r.off || []).forEach(function (id) { off[id] = 1; });
        var rec = lsGet('warmth.stk.mine.rec', []), rank = new Map(), groups = new Map();
        if (Array.isArray(rec)) rec.forEach(function (id, i) { if (!rank.has(id)) rank.set(id,i); });
        var cats = r.cats.filter(function (c) { return c && c.id; }), lookup = new Map(), byId = new Map();
        cats.forEach(function (c) { lookup.set(c.id, c); });
        mine.forEach(function (s,i) {
          byId.set(s.id,s);
          s._k = i;
          if (s.catId && !lookup.has(s.catId)) s.catId = null;
          var key = s.catId || 'none';
          if (!groups.has(key)) groups.set(key, []);
          groups.get(key).push(s);
        });
        groups.forEach(function (items) {
          items.sort(function (a,b) { return (a.createdAt || 0) - (b.createdAt || 0) || (a.id < b.id ? -1 : 1); });
        });
        if (rank.size) mine.sort(function (a,b) {
          return (rank.get(a.id) ?? 1e9) - (rank.get(b.id) ?? 1e9) || a._k - b._k;
        });
        lib = { mine: mine, builtin: bi, off: off, cats: cats, lookup:lookup, groups:groups, byId:byId, revision:r.revision, loaded: true, limit: r.limit || 0, hasCats: r.hasCats, atomicEdit: r.atomicEdit, atomicCategory: r.atomicCategory };
        bump();
        return lib;
      }).catch(function () {
        if (request === loading && current()) { loadIssue = true; bump(); }
        return lib;
      }).then(function (x) { if (loading === request) loading = null; return x; });
      loading = request;
      return request;
    }
    function catOf(id) { return lib.lookup?.get(id) || null; }
    // 一個分類裡的表情包：照加進來的順序（第一張＝預設封面）；'none'＝未分類
    function inCat(id) {
      return lib.groups?.get(id) || [];
    }
    function catName(id) { if (!id || id === 'none') return '未分類'; var c = catOf(id); return c ? c.name : '未分類'; }

    // 內建表情包也放進角色的表情包庫（照「管理」裡的設定：停用的不放、改過名字的用新名字），角色才會用
    var syncing = false, syncT = 0, active = false, needSync = true, syncRead;
    function builtinSnapshot(before, signal) {
      // Only a complete, newly loaded panel may replace the small read.
      // A failed or legacy per-character list must not drive deletions.
      if (loading) return loading.then(function (fresh) {
        return fresh !== before && fresh.hasCats ? fresh.builtin : null;
      });
      return W.api('/api/sticker-lib?view=builtin', {signal:signal}).then(function (data) {
        if (!data || !Array.isArray(data.stickers) ||
            (data.view !== 'builtin' && !Array.isArray(data.cats))) return null;
        var result = Object.create(null);
        for (var i=0; i<data.stickers.length; ++i) {
          var row = data.stickers[i];
          if (!row || !row.id || typeof row.name !== 'string' || typeof row.url !== 'string') return null;
          var m = BUILTIN.exec(row.url);
          if (m) result[m[1]] = row;
          else if (data.view === 'builtin') return null;
        }
        return result;
      });
    }
    function syncBuiltin() {
      syncT = 0;
      if (syncing || !active || !needSync || !W.isCurrentProfile() || typeof inst.stkAll !== 'function') return;
      var cid = anyChar(), owner = W.draftOwner(), before = lib;
      if (!cid) return;
      var valid = function () { return active && W.isCurrentProfile() && owner === W.draftOwner() && anyChar() === cid; };
      needSync = false;
      syncing = true;
      var retry = false;
      var read = syncRead = new AbortController();
      builtinSnapshot(before,read.signal).then(function (builtin) {
        if (read.signal.aborted || !valid() || !builtin || needSync) { retry = true; return; }
        var want = {}, add = [], del = [], ren = [];
        inst.stkAll().forEach(function (st) { if (!st.x) want[st.id] = st; });
        Object.keys(builtin).forEach(function (sid) {
          var have = builtin[sid], st = want[sid];
          if (!st) del.push(have.id);
          else if (have.name !== st.n.slice(0, 16)) ren.push([have.id, st]);
        });
        Object.keys(want).forEach(function (sid) {
          if (builtin[sid]) return;
          var st = want[sid], url = new URL(st.u, location.href).href;
          add.push(st.n.replace(/[|｜\[\]=]/g, ' ').slice(0, 16) + '|' + st.t.join('、').slice(0, 40) + ' ' + url);
        });
        var jobs = [];
        if (add.length) jobs.push(W.api('/api/stickers/import', { body: { characterId: cid, shared: true, text: add.join('\n') } }).catch(function () { return null; }));
        del.forEach(function (id) { jobs.push(W.api('/api/stickers/' + encodeURIComponent(id), { method: 'DELETE' }).catch(function () { return null; })); });
        ren.forEach(function (x) { jobs.push(W.api('/api/stickers/' + encodeURIComponent(x[0]) + '/edit', { method: 'PUT', body: { name: x[1].n, meaning: x[1].t.join('、') } }).catch(function () { return null; })); });
        return Promise.all(jobs).then(function (results) {
          if (results.some(function (r) { return r == null; })) retry = true;
          // Keep a closed, never-opened sticker drawer completely cold.
          if (jobs.length && valid() && (loading || lib.loaded)) return load(true);
        });
      }).catch(function () { retry = true; }).then(function () {
        syncRead = null;
        syncing = false;
        // A user edit during the read gets one new pass. On failure wait
        // for reconnect or a new visit instead of spinning offline.
        if (needSync) scheduleSync(1200);
        else if (retry) needSync = true;
      });
    }
    // 「管理」裡改了內建表情的設定：晚一點同步一次
    var origSet = inst.stkSet;
    function scheduleSync(delay) {
      clearTimeout(syncT); syncT = 0;
      if (!needSync || syncing || !active || !W.isCurrentProfile() || !anyChar()) return;
      syncT = setTimeout(syncBuiltin, delay);
    }
    if (typeof origSet === 'function') inst.stkSet = function () {
      var r = origSet.apply(this, arguments);
      needSync = true; scheduleSync(1500);
      return r;
    };
    // New accounts may get their first character long after the first
    // thirty seconds. No repeated queries while the account is empty.
    function resumeSync() { if (!syncT) scheduleSync(1200); }
    document.addEventListener('wos:chat-roster', resumeSync);
    window.addEventListener('online', resumeSync);
    W.onVisibility(function (show) {
      active = show;
      if (!show && syncRead) { needSync = true; syncRead.abort(); }
      if (show && lib.loaded && (mgr || inst.state.stkOn)) load(false,true);
      scheduleSync(1200);
    });

    // ---------- 傳出去 ----------
    function sendMine(st) {
      var s0 = inst.state, who = s0.who;
      if (!st || s0.view !== 'chat') return;
      inst.setState({ replyTo: null, stkDet: null });
      inst.push(who, [{ from: 'me', type: 'stk', stkUrl: st.url, stkName: st.name, stkMean: st.meaning || '' }]);
      var rec = lsGet('warmth.stk.mine.rec', []).filter(function (x) { return x !== st.id; });
      rec.unshift(st.id); lsSet('warmth.stk.mine.rec', rec.slice(0, 60));
      recPush('m:' + st.id);
      var conv = convOf(who);
      if (!conv) return;
      var body = { type: 'sticker', sticker: st.name + (st.meaning ? '（' + st.meaning + '）' : ''), url: st.url, name: st.name, meaning: st.meaning || '' };
      var post = function () { W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/action', { body: body }).catch(function () {}); };
      // 動圖：先請後端把第一格轉好（看圖的模型拿第一格看），再送出去；轉不了也照送
      if (/^\/uploads\/[\w.-]+\.(gif|webp|png)$/i.test(st.url || '')) W.api('/api/stickers/warm', { body: { url: st.url } }).catch(function () {}).then(post);
      else post();
    }
    // 「最近」分頁：自己上傳的（m:id）和內建的（b:s045）照傳出去的順序排在一起
    var REC2 = 'warmth.stk.rec2';
    function recPush(k) { var r = lsGet(REC2, []).filter(function (x) { return x !== k; }); r.unshift(k); lsSet(REC2, r.slice(0, 40)); }
    if (typeof inst.stkSend === 'function') { var origSend = inst.stkSend; inst.stkSend = function (id) { var s0 = inst.state, ok = s0 && s0.view === 'chat' && typeof inst.stkGet === 'function' && inst.stkGet(id); var r = origSend.apply(this, arguments); if (ok) recPush('b:' + id); return r; }; }

    // ---------- 表情包面板：多一個「我的」分頁（第一格上傳、第二格整理） ----------
    var ICON = function (d, c1, c2) {
      return cssURL('data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect x="3" y="3" width="50" height="50" rx="16" fill="url(#g)" opacity=".24"/><rect x="3.5" y="3.5" width="49" height="49" rx="15.5" fill="none" stroke="' + c1 + '" stroke-opacity=".7" stroke-dasharray="5 4"/><path d="' + d + '" fill="none" stroke="' + c1 + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
    };
    var PLUS = ICON('M28 18v20M18 28h20', '#FF9FCF', '#9D8CFF'), TIDY = ICON('M18 21h20M18 28h20M18 35h12', '#9FCAFF', '#7FE3BD'),
      GEAR = ICON('M28 22.5a5.5 5.5 0 1 1 0 11 5.5 5.5 0 0 1 0-11zM28 15v4M28 37v4M15 28h4M37 28h4M18.8 18.8l2.8 2.8M34.4 34.4l2.8 2.8M18.8 37.2l2.8-2.8M34.4 21.6l2.8-2.8', '#FFD36B', '#FF9FCF');
    var lpT = 0, lpHit = false;
    function cellOf(st) {
      return {
        id: st.id, src: st.url, bp: 'center', bi: thumbFill, bs: 'contain',
        aria: '傳送表情：' + st.name + (st.meaning ? '（' + st.meaning + '）' : '') + '，長按可以整理',
        go: function () { if (lpHit) { lpHit = false; return; } sendMine(st); },
        down: function () { clearTimeout(lpT); lpHit = false; lpT = setTimeout(function () { lpHit = true; editSheet(st); }, 480); },
        up: function () { clearTimeout(lpT); }
      };
    }
    function noop() {}
    function tool(id, bi, aria, go) { return { id: id, bp: 'center', bi: bi, bs: 'contain', aria: aria, go: go, down: noop, up: noop }; }
    // 內建表情（sprite 圖上的一格）
    function builtinCell(id) {
      var st = typeof inst.stkGet === 'function' ? inst.stkGet(id) : null;
      if (!st) return null;
      return { id: id, bp: inst.stkThumb(st.i), bi: '', bs: '', aria: '傳送表情：' + st.n + '，長按看詳情', go: function () { inst.stkTapCell(id); }, down: function () { inst.stkLpDown(id); }, up: function () { inst.stkLpUp(); } };
    }
    // 分頁：長按分類分頁＝分類設定（長按完不要再當成點一下）
    var tlpT = 0, tlpHit = false;
    function tabOf(key, n, aria, ic, src, on, go, hold) {
      return {
        n: n, aria: aria || n, ic: ic || '0', src: src, bi: src ? thumbFill : 'none', on: String(!!on),
        go: function () { if (tlpHit) { tlpHit = false; return; } go(); },
        down: hold ? function () { clearTimeout(tlpT); tlpHit = false; tlpT = setTimeout(function () { tlpHit = true; hold(); }, 520); } : noop,
        up: hold ? function () { clearTimeout(tlpT); } : noop
      };
    }
    var origPanel = inst.stkPanelVals;
    inst.stkPanelVals = function () {
      var v = origPanel.apply(this, arguments);
      if (!v || !v.on) { ranges=null; return v; }
      if (lib.mine.length || lib.cats.length) watchThumbs();
      var s = inst.state, tab = s.stkTab || 'all', q = (s.stkQ || '').trim().toLowerCase();
      if (!lib.loaded && !loadIssue) load();
      // 分類被刪掉了：回到「我的」
      if (/^cat:/.test(tab) && lib.loaded && !catOf(tab.slice(4))) tab = 'mine';
      if (tab === 'unc' && lib.loaded && !lib.cats.length) tab = 'mine';
      v.items = (v.items || []).map(function (it) { return Object.assign({ bi: '', bs: '' }, it); });
      var set = function (k) { return function () { inst.setState({ stkTab: k, stkQ: '' }); }; };
      var base = (v.tabs || []).map(function (t) { return Object.assign({ aria: t.n, ic: '0', bi: 'none', down: noop, up: noop }, t); });
      // 最近、收藏、全部（內建） → 我的、未分類、每個分類（封面＋名字）、＋ → 內建的場合
      var mid = [tabOf('mine', '我的' + (lib.mine.length ? ' ' + lib.mine.length : ''), '我的表情包（全部 ' + lib.mine.length + ' 張）', '0', '', !q && tab === 'mine', set('mine'))];
      if (lib.cats.length) {
        var nUnc = inCat('none').length;
        mid.push(tabOf('unc', '未分類' + (nUnc ? ' ' + nUnc : ''), '未分類的表情包（' + nUnc + ' 張）', '0', '', !q && tab === 'unc', set('unc')));
        lib.cats.forEach(function (c) {
          mid.push(tabOf('cat:' + c.id, c.name, '表情包分類：' + c.name + '（' + c.count + ' 張），長按可以設定', '1', c.coverUrl, !q && tab === 'cat:' + c.id, set('cat:' + c.id), function () { catSheet(c.id); }));
        });
      }
      if (lib.hasCats) mid.push(tabOf('new', '＋', '新增表情包分類', '2', '', false, function () { newCat(function (c) { inst.setState({ stkTab: 'cat:' + c.id, stkQ: '' }); }); }));
      v.tabs = base.slice(0, 3).concat(mid, base.slice(3));
      if (q) {
        var hit = lib.mine.filter(function (st) { return (st.name + ' ' + (st.meaning || '') + ' ' + catName(st.catId)).toLowerCase().indexOf(q) >= 0; });
        if (hit.length) { v.empty = false; return windowItems(v,tab,q,hit); }
      } else if (tab === 'rec') {
        // 最近：自己上傳的和內建的混在一起，照傳出去的順序
        var seen = {}, L = [];
        lsGet(REC2, []).concat((s.stk && s.stk.rec || []).map(function (id) { return 'b:' + id; })).forEach(function (k) {
          if (seen[k] || L.length >= 40) return; seen[k] = 1;
          if (k.indexOf('m:') === 0) { var st = lib.byId?.get(k.slice(2)); if (st) L.push(cellOf(st)); }
          else if (k.indexOf('b:') === 0) { var c = builtinCell(k.slice(2)); if (c) L.push(c); }
        });
        v.items = L; v.empty = !L.length;
      } else if (tab === 'all') {
        v.empty = !lib.mine.length && !v.items.length;
        return windowItems(v,tab,q,lib.mine);
      } else if (tab === 'mine' || tab === 'unc' || /^cat:/.test(tab)) {
        var cid = tab === 'mine' ? '' : tab === 'unc' ? 'none' : tab.slice(4), c0 = cid && cid !== 'none' ? catOf(cid) : null;
        var list = cid ? inCat(cid) : lib.mine;
        var tools = [tool('up', PLUS, c0 ? '上傳表情包到「' + c0.name + '」（可以一次選很多張）' : '上傳表情包（可以一次選很多張）', function () { pick(cid && cid !== 'none' ? cid : null); })];
        if (c0) tools.push(tool('cset', GEAR, '「' + c0.name + '」的設定：改名、封面、給誰用、刪除', function () { catSheet(c0.id); }));
        tools.push(tool('tidy', TIDY, '整理我的表情包' + (cid ? '（' + catName(cid) + '）' : ''), function () { openMgr(cid || 'all'); }));
        if (loadIssue) tools.unshift(tool('retry', TIDY, '重新讀取表情包', function () { if (!loading) load(true); }));
        v.items = [];
        v.empty = false;
        if (!list.length) {
          v.empty = true;
          v.emptyT = loadIssue ? '讀取失敗，點第一格重試。' : !lib.loaded ? '讀取中…' : c0 ? '「' + c0.name + '」還沒有表情包：點「＋」一次選很多張上傳到這裡，或到「整理」把表情包搬過來' : cid === 'none' ? '每一張都分好類了' : '還沒有自己的表情包：點「＋」一次選很多張上傳（GIF、PNG、WebP、JPG 都可以），會一直留在這台裝置，角色也會拿來用';
        }
        return windowItems(v,tab,q,list,tools);
      }
      return windowItems(v,tab,q);
    };

    // ---------- 上傳（一次很多張） ----------
    // catId：上傳到哪個分類（空的＝未分類）
    function pick(catId) {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/gif,image/png,image/webp,image/jpeg,image/apng,image/*'; inp.multiple = true; inp.style.display = 'none';
      inp.addEventListener('change', function () { var f = Array.prototype.slice.call(inp.files || []); inp.remove(); if (f.length) uploadMany(f, typeof catId === 'string' ? catId : null); });
      document.body.appendChild(inp);
      inp.click();
    }
    function seeLib() {
      var T = window;
      try { if (window.top && window.top.document) T = window.top; } catch (e) { T = window; }
      if (T.WarmthSee) return Promise.resolve(T.WarmthSee);
      if (T.__wsLoad) return T.__wsLoad;
      T.__wsLoad = new Promise(function (res) {
        try {
          var s = T.document.createElement('script');
          s.src = new URL('see.js', location.href).href;
          s.onload = function () { res(T.WarmthSee || null); };
          s.onerror = function () { T.__wsLoad = null; res(null); };
          T.document.head.appendChild(s);
        } catch (e) { T.__wsLoad = null; res(null); }
      });
      return T.__wsLoad;
    }
    function prep(file) {
      return seeLib().then(function (S) {
        if (!S) return prep0(file);
        return S.prep(file, { purpose: 'sticker' }).then(function (r) { if (!r.ok) throw new Error(r.text); return { blob: r.blob, ext: r.ext }; });
      });
    }
    function prep0(file) {   // 載不到 os/see.js 時的舊做法（動圖照原檔；PNG／WebP 不會變 JPEG）
      if (/gif|apng/i.test(file.type)) return file.size <= 3 * 1024 * 1024 ? Promise.resolve({ blob: file, ext: /gif/i.test(file.type) ? 'gif' : 'png' }) : Promise.reject(new Error('動圖最多 3MB，請先壓小再上傳'));
      if (/png|webp/i.test(file.type) && file.size <= 1024 * 1024) return Promise.resolve({ blob: file, ext: /webp/i.test(file.type) ? 'webp' : 'png' });
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          try {
            var max = 320, k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
            var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            var jpeg = /jpe?g/i.test(file.type);
            var done = function (b, ext) { if (b) res({ blob: b, ext: ext }); else rej(new Error('這張圖讀不出來')); };
            if (jpeg) { c.toBlob(function (b) { done(b, 'jpg'); }, 'image/jpeg', 0.88); return; }
            c.toBlob(function (b) {
              if (b && /webp/.test(b.type)) done(b, 'webp');
              else c.toBlob(function (b2) { done(b2, 'png'); }, 'image/png');
            }, 'image/webp', 0.86);
          } catch (e) { URL.revokeObjectURL(url); rej(e); }
        };
        im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('讀不出來（HEIC 等格式請先轉成 JPG／PNG）')); };
        im.src = url;
      });
    }
    function upload(blob, ext) {
      var fd = new TOP.FormData();
      fd.append('file', blob, 'sticker.' + ext);
      return host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) {
        return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
      });
    }
    var JUNK = /^(img|image|dsc|dcim|pxl|photo|pic|screenshot|screen ?shot|截圖|螢幕截圖|屏幕截图|微信图片|微信圖片|下載|download|file|未命名|untitled)[\W_]*[\w-]*$|^[\da-f_-]{6,}$|^\d[\d\W_]*$/i;
    function nameFrom(file, taken, n) {
      var b = String(file.name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').replace(/[|｜\[\]=]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!b || JUNK.test(b)) b = '表情' + n;
      b = Array.from(b).slice(0, 14).join('');
      var nm = b, k = 2;
      while (taken[nm.toLowerCase()]) nm = Array.from(b).slice(0, 13).join('') + (k++);
      taken[nm.toLowerCase()] = 1;
      return nm;
    }
    var busy = false;
    // 一個分類如果整包只給某個角色用：新上傳的也給 TA
    function catOwner(catId) {
      var L = catId ? inCat(catId) : [], w = L.length ? L[0].characterId || null : null;
      return w && L.every(function (s) { return s.characterId === w; }) ? w : null;
    }
    function uploadMany(files, catId) {
      if (busy) { flash('上一批還在上傳'); return; }
      var cid = anyChar();
      if (!cid) { flash('聊天還沒接上，稍等一下再試'); return; }
      busy = true;
      var total = files.length, done = 0, fail = [], added = [];
      var ov = progress(catId && catOf(catId) ? '上傳到「' + catOf(catId).name + '」' : '上傳表情包', '0 / ' + total);
      var owner = null;
      load(true).then(function () {
        if (catId && !catOf(catId)) catId = null;
        owner = catOwner(catId);
        var taken = {};
        lib.mine.concat(Object.keys(lib.builtin).map(function (k) { return lib.builtin[k]; })).forEach(function (s) { taken[String(s.name).toLowerCase()] = 1; });
        var seq = lib.mine.length;
        var step = function (i) {
          if (i >= files.length) return Promise.resolve();
          var f = files[i];
          return prep(f).then(function (p) { return upload(p.blob, p.ext); }).then(function (url) {
            var nm = nameFrom(f, taken, ++seq);
            var body = { name: nm, meaning: '', url: url, shared: !owner };
            if (catId) body.catId = catId;
            return W.api('/api/characters/' + encodeURIComponent(owner || cid) + '/stickers', { body: body });
          }).then(function (st) { if (st) added.push(st); }, function (e) { fail.push((f.name || '圖片') + '：' + (e && e.message ? e.message : '失敗')); })
            .then(function () { done++; ov.set(done + ' / ' + total, done / total); return step(i + 1); });
        };
        return step(0);
      }).then(function () {
        busy = false;
        return load(true);
      }).then(function () {
        inst.setState({ stkTab: catId ? 'cat:' + catId : 'mine', stkQ: '' });
        paintMgr();
        addedSheet(ov);
      }, function () { busy = false; });
      function addedSheet(ov) {
        var unnamed = added.filter(function (s) { return /^表情\d+$/.test(s.name); });
        ov.finish(
          '加入了 ' + added.length + ' 張' + (catId && catOf(catId) ? '到「' + catOf(catId).name + '」' : '') + (fail.length ? '，' + fail.length + ' 張沒成功' : ''),
          (fail.length ? '<p class="sp-fail">' + fail.slice(0, 4).map(esc).join('<br>') + (fail.length > 4 ? '<br>…' : '') + '</p>' : '') +
          '<p class="xp-note">已經存在這台裝置，角色聊天時也會挑來用。' + (unnamed.length ? '有 ' + unnamed.length + ' 張還沒有名字：可以讓 AI 看圖幫忙取名（會用到一點 AI 額度）。' : '') + '</p>',
          unnamed.length ? [['命名', '讓 AI 幫忙命名', function () { autoName(unnamed); }], ['ok', '好']] : [['ok', '好']]
        );
        inst.setState({ stkTab: catId ? 'cat:' + catId : 'mine', stkQ: '' });
      }
    }

    // ---------- AI 看圖取名 ----------
    function needsName(st) {
      return !st.name || /^表情\s*\d+$/.test(st.name.trim()) || !String(st.meaning || '').trim();
    }
    var naming = false;
    async function autoName(list) {
      if (naming) { flash('上一批還在命名'); return; }
      if (!list.length) { flash('沒有需要命名的表情包'); return; }
      if (!W.isCurrentProfile()) { flash('帳號已切換，請重新開啟表情包'); return; }
      naming = true;
      var title = 'AI 看圖取名', total = list.length, saved = 0, done = 0, size = 6;
      var ov = progress(title, '0 / ' + total), pending = [], failures = new Map();
      var stop = false, error = '', code = '', controller = new AbortController();
      var leave = function () { stop = true; controller.abort(); };
      window.addEventListener('wos:discard', leave);
      window.addEventListener('pagehide', leave);
      var more = ov.el.querySelector('.sp-more');
      more.innerHTML = '<p class="xp-note">每次最多辨識 6 張，只補上缺少的名字或用途。會使用 AI 服務額度。</p>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-stop>完成這批後停止</button></div>';
      more.querySelector('[data-stop]').addEventListener('click', function () {
        stop = true;
        this.disabled = true;
        this.textContent = '正在完成這批…';
      });
      try {
        while (!stop && done < total) {
          if (!W.isCurrentProfile()) { leave(); break; }
          var batch = list.slice(done,done+size);
          var response = await W.api('/api/stickers/describe', {
            body:{ids:batch.map(function (s) { return s.id; })}, signal:controller.signal
          });
          if (!Array.isArray(response && response.items)) {
            code = 'storage';
            error = '請重新整理頁面，載入新版表情包功能';
            break;
          }
          var results = new Map(response.items.map(function (item) { return [item.id,item]; }));
          batch.forEach(function (st) {
            var item = results.get(st.id);
            if (item && item.name && item.meaning && !item.error) {
              st.name = item.name;
              st.meaning = item.meaning;
              saved++;
            } else {
              var why = item && item.error || '沒有收到辨識結果';
              failures.set(why,(failures.get(why) || 0)+1);
              if (!item || item.retry) pending.push(st);
            }
          });
          done += batch.length;
          ov.set(done + ' / ' + total + '　已儲存 ' + saved + ' 張', done / total);
        }
      } catch (e) {
        code = e?.data?.code || '';
        error = e?.data?.error || (e?.status ? 'AI 服務暫時無法使用（' + e.status + '）' : '連線中斷，請稍後再試');
      } finally {
        window.removeEventListener('wos:discard', leave);
        window.removeEventListener('pagehide', leave);
        naming = false;
      }
      if (controller.signal.aborted || !W.isCurrentProfile()) { close(ov.el); return; }
      if (saved) await load(true);
      var left = total-saved;
      var heading = !left ? '命名完成' : stop ? '已停止命名' : saved ? '部分命名完成' : '未完成命名';
      var detail = '已儲存 ' + saved + ' / ' + total + ' 張' + (left ? '，還有 ' + left + ' 張未完成。' : '，可以在「整理」裡修改名字和用途。');
      if (error) detail += '<br>' + esc(error);
      failures.forEach(function (n,why) { detail += '<br>' + n + ' 張' + esc(why); });
      var rest = pending.concat(list.slice(done));
      function remaining() {
        var ids = new Set(rest.map(function (st) { return st.id; }));
        return lib.mine.filter(function (st) { return ids.has(st.id) && needsName(st); });
      }
      var btns = [];
      if (rest.length && !/^(account|refused|storage)$/.test(code))
        btns.push(['resume', '繼續處理 ' + rest.length + ' 張', function () { autoName(remaining()); }]);
      btns.push(['ok','好']);
      ov.finish(heading, '<p class="xp-note" role="status">' + detail + '</p>',btns);
    }


    // ---------- 浮層 ----------
    function overlay(cls, html, label) {
      var el = document.createElement('div');
      el.className = 'xp-ov ' + cls;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      if (label) el.setAttribute('aria-label', label);
      el.innerHTML = html;
      if (html.includes('data-stk-src')) watchThumbs();
      root.appendChild(el);
      var field = el.matches('.sp-ed,.sp-ask') && el.querySelector('[data-n]');
      var prior = document.activeElement;
      // Keyboard navigation or a tap may reach another field while the
      // sheet is entering. Never move the caret back after that choice.
      function touched() { field = null; }
      if (field) {
        el.addEventListener('pointerdown', touched, true);
        el.addEventListener('focusin', touched, true);
      }
      requestAnimationFrame(function () { requestAnimationFrame(function () {
        el.removeEventListener('pointerdown', touched, true);
        el.removeEventListener('focusin', touched, true);
        if (el.__closing || !el.isConnected) return;
        el.classList.add('xp-in');
        if (field && active && prior === document.activeElement && !document.hidden && root.lastElementChild === el)
          try { field.focus({ preventScroll:true }); } catch (_) { /* optional focus */ }
      }); });
      return el;
    }
    function close(el, then) {
      if (!el || el.__closing) return;
      el.__closing = true;
      el.stopCells?.();
      el.stopCells=null;
      if (el.filterTimer) clearTimeout(el.filterTimer);
      el.classList.remove('xp-in'); el.classList.add('xp-out');
      setTimeout(function () { el.remove(); if (then) then(); }, REDUCE ? 10 : 300);
    }
    function progress(title, sub) {
      var el = overlay('xp-sheet sp-prog', '<div class="xp-scrim"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div><h3>' + esc(title) + '</h3>' +
        '<div class="sp-bar" aria-hidden="true"><i></i></div><p class="sp-sub" role="status" aria-live="polite">' + esc(sub) + '</p><div class="sp-more"></div></div>', title);
      return {
        el: el,
        set: function (t, k) { el.querySelector('.sp-sub').textContent = t; el.querySelector('.sp-bar i').style.width = Math.round(Math.min(1, k || 0) * 100) + '%'; },
        finish: function (t, html, btns) {
          el.querySelector('h3').textContent = t;
          el.setAttribute('aria-label', t);
          el.querySelector('.sp-bar').remove(); el.querySelector('.sp-sub').remove();
          var more = el.querySelector('.sp-more');
          more.innerHTML = (html || '') + '<div class="xp-row">' + (btns || []).map(function (b, i) { return '<button type="button" class="' + (i === btns.length - 1 ? 'xp-go' : 'xp-b2') + '" data-b="' + i + '">' + esc(b[1]) + '</button>'; }).join('') + '</div>';
          more.addEventListener('click', function (e) { var b = e.target.closest('[data-b]'); if (!b) return; var B = btns[+b.getAttribute('data-b')]; close(el, B && B[2]); });
          el.querySelector('.xp-scrim').addEventListener('click', function () { close(el); });
          var f = more.querySelector('.xp-go'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
        }
      };
    }

    // A single spacer keeps native scroll position and the correct extent.
    // The manager and cover strip use event delegation on the parent sheet.
    function sheetCells(el,grid,count,html,empty,label,across,reset) {
      const offset=reset ? 0 : across ? grid.scrollLeft : grid.scrollTop;
      el.stopCells?.();
      el.stopCells=null;
      if (count<=160) {
        grid.innerHTML=count ? Array.from({length:count},(_,i)=>html(i)).join('') : empty;
        if (across) grid.scrollLeft=offset;
        else grid.scrollTop=offset;
        return;
      }
      const cols=across ? 1 : 4;
      const host=document.createElement('div'), template=document.createElement('template');
      host.className='sp-rack';
      host.setAttribute('role','group');
      host.setAttribute('aria-label',label+'，可用方向鍵移動');
      // Row height follows text scaling. The icon and padding use 76px.
      const stride=across ? 64 : Math.ceil(84+1.35*(parseFloat(getComputedStyle(grid).fontSize)||11));
      if (across) {
        host.style.width=(stride*count-8)+'px';
        host.style.gridAutoColumns=(stride-8)+'px';
      } else {
        host.style.height=(Math.ceil(count/cols)*stride-8)+'px';
        host.style.gridTemplateColumns='repeat(4,minmax(0,1fr))';
        host.style.gridAutoRows=(stride-8)+'px';
      }
      grid.replaceChildren(host);
      if (across) grid.scrollLeft=offset;
      else grid.scrollTop=offset;
      el.stopCells=cellWindow(grid,host,count,cols,stride,function(i){
        template.innerHTML=html(i);
        return template.content.firstElementChild;
      },across);
    }

    // ---------- 整理我的表情包 ----------
    // mgrCat：看哪個分類（'all' 全部、'none' 未分類、或分類 id）；pickOn：多選模式（選好命名或搬到別的分類）
    var mgr = null, mgrQ = '', mgrCat = 'all', pickOn = false, picked = {};
    function openMgr(cat) {
      if (typeof cat === 'string') mgrCat = cat; else if (!mgr) mgrCat = 'all';
      if (mgr) { paintMgr(); return; }
      pickOn = false; picked = {}; mgrQ = '';
      inst.setState({ stkOn: false });
      mgr = overlay('xp-sheet sp-mgr', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="sp-hd"><h3>我的表情包</h3><button type="button" class="sp-x" data-x="close" aria-label="關閉">完成</button></div>' +
        '<p class="sp-cnt" data-cnt></p><button type="button" class="sp-link" data-x="retry" hidden>讀取失敗，重新讀取表情包</button>' +
        '<div class="xp-row sp-acts"><button type="button" class="xp-go" data-x="up" data-up>＋ 上傳多張</button><button type="button" class="xp-b2" data-x="ai">AI 命名</button></div>' +
        '<div class="sp-cath"><span class="sp-lb">分類</span><button type="button" class="sp-link" data-x="cats">管理分類</button></div>' +
        '<div class="sp-cats" role="tablist" aria-label="表情包分類" data-cats></div>' +
        '<div class="sp-catbar" data-catbar></div>' +
        '<div class="sp-freq"><span class="sp-lb">角色多常主動丟表情包</span><div class="sp-chips" role="radiogroup" aria-label="角色多常主動丟表情包" data-freq>' +
          [['off', '不丟'], ['rare', '很少'], ['normal', '剛好'], ['often', '常常']].map(function (x) { return '<button type="button" role="radio" aria-checked="false" data-x="freq" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
        '<label class="xp-field"><span class="sr">搜尋</span><input data-q placeholder="搜尋名字或用途" autocomplete="off"></label>' +
        '<div class="sp-grid" data-grid></div>' +
        '<div class="sp-selbar" data-selbar hidden><span data-seln></span><button type="button" class="xp-b2" data-x="selall">全選</button><button type="button" class="xp-go" data-x="moveto">移到分類…</button></div>' +
        '<p class="xp-note">存在這台裝置的聊天資料庫（瀏覽器），會跟聊天記錄一起寫進「我的 → 資料與儲存 → 備份到檔案」，換手機時用備份還原。<span data-keep></span></p></div>', '我的表情包');
      mgr.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x],[data-id]');
        if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') { close(mgr); mgr = null; pickOn = false; picked = {}; return; }
        if (x === 'retry') { if (!loading) { b.hidden=true; load(true); } return; }
        if (x === 'up') { pick(mgrCat !== 'all' && mgrCat !== 'none' ? mgrCat : null); return; }
        if (x === 'mcat') { mgrCat = b.getAttribute('data-v') || 'all'; picked = {}; paintMgr(); return; }
        if (x === 'newcat') { newCat(function (c) { mgrCat = c.id; paintMgr(); }); return; }
        if (x === 'cats') { openCats(); return; }
        if (x === 'cset') { if (catOf(mgrCat)) catSheet(mgrCat); return; }
        if (x === 'pick') { pickOn = !pickOn; picked = {}; paintMgr(); return; }
        if (x === 'selall') { var all = mgrList(), every = all.length && all.every(function (s) { return picked[s.id]; }); picked = {}; if (!every) all.forEach(function (s) { picked[s.id] = 1; }); paintMgr(); return; }
        if (x === 'moveto') { var ids = Object.keys(picked); if (!ids.length) { flash('先點選要搬的表情包'); return; } moveSheet(ids, function () { pickOn = false; picked = {}; paintMgr(); }); return; }
        if (x === 'ai') {
          var scope = mgrList().filter(function (st) { return !pickOn || picked[st.id]; });
          if (pickOn && !scope.length) { flash('先選擇想命名的表情包'); return; }
          autoName(scope.filter(needsName));
          return;
        }
        if (x === 'freq') { setFreq(b.getAttribute('data-v')); return; }
        if (x === 'keep') { askKeep(); return; }
        var id = b.getAttribute('data-id'), st = lib.byId?.get(id);
        if (st && pickOn) {
          if (picked[id]) delete picked[id]; else picked[id] = 1;
          // 勾選時保留原按鈕、焦點、捲動位置和縮圖，不重建整份圖片清單。
          b.classList.toggle('sp-picked',!!picked[id]);
          b.setAttribute('aria-pressed',String(!!picked[id]));
          mgr.querySelector('[data-seln]').textContent = '已選 ' + Object.keys(picked).length + ' 張';
          return;
        }
        if (st) editSheet(st);
      });
      mgr.querySelector('[data-q]').addEventListener('input', function (e) {
        mgrQ = String(e.target.value || '').trim().toLowerCase();
        clearTimeout(mgr.filterTimer);
        if (lib.mine.length>160) mgr.filterTimer=setTimeout(paintMgr,65);
        else paintMgr();
      });
      load(false,true);
      paintMgr();
      keepNote();
      W.api('/api/sticker-freq').then(function (r) { paintFreq(r && r.freq); }, function () { paintFreq('normal'); });
    }
    var FREQ_TXT = { off: '角色不會自己丟表情包（你傳的 TA 還是看得懂）', rare: '心情很明顯時才丟一張', normal: '情緒到了就丟一張，大約三、四則一次', often: '開心、撒嬌、吐槽、晚安都會丟，大約兩、三則一次' };
    function paintFreq(f) {
      if (!mgr) return;
      Array.prototype.forEach.call(mgr.querySelectorAll('[data-x="freq"]'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === f)); });
      var lb = mgr.querySelector('.sp-freq .sp-lb'); if (lb) lb.setAttribute('data-sub', FREQ_TXT[f] || '');
    }
    function setFreq(f) {
      paintFreq(f);
      W.api('/api/sticker-freq', { method: 'PUT', body: { freq: f } }).then(function () { flash('好了：' + (FREQ_TXT[f] || '')); }, function (e) { flash(e && e.message ? e.message : '沒有存到'); });
    }
    function mgrList() {
      if (mgrCat !== 'all' && mgrCat !== 'none' && !catOf(mgrCat)) mgrCat = 'all';
      var base = mgrCat === 'all' ? lib.mine : inCat(mgrCat);
      if (!mgrQ) return base;
      return base.filter(function (s) { return (s.name + ' ' + (s.meaning || '')).toLowerCase().indexOf(mgrQ) >= 0; });
    }
    function chip(v, label, n, src, on) {
      return '<button type="button" role="tab" class="sp-chip' + (src ? ' sp-chip-ic' : '') + '" data-x="mcat" data-v="' + esc(v) + '" aria-selected="' + (on ? 'true' : 'false') + '" aria-label="' + esc(label + '（' + n + ' 張）') + '">' +
        (src ? thumb(src) : '') + '<span>' + esc(label) + '</span><em>' + n + '</em></button>';
    }
    function paintMgr() {
      if (!mgr) return;
      clearTimeout(mgr.filterTimer);
      if (lib.mine.length || lib.cats.length) watchThumbs();
      mgr.querySelector('[data-x="retry"]').hidden = !loadIssue;
      var L = mgrList(), c0 = catOf(mgrCat);
      var nOff = lib.mine.filter(function (s) { return lib.off[s.id]; }).length;
      mgr.querySelector('[data-cnt]').textContent = lib.mine.length + ' 張' + (lib.cats.length ? '・' + lib.cats.length + ' 個分類' : '') + (nOff ? '・' + nOff + ' 張角色不用' : '') + '・內建 ' + Object.keys(lib.builtin).length + ' 張也給角色用';
      var up = mgr.querySelector('[data-up]');
      up.textContent = c0 ? '＋ 上傳到這包' : '＋ 上傳多張';
      up.setAttribute('aria-label', c0 ? '上傳表情包到「' + c0.name + '」（可以一次選很多張）' : '上傳表情包（可以一次選很多張）');
      var cats = mgr.querySelector('[data-cats]'), sl = cats.scrollLeft;
      cats.innerHTML = chip('all', '全部', lib.mine.length, '', mgrCat === 'all') + chip('none', '未分類', inCat('none').length, '', mgrCat === 'none') +
        lib.cats.map(function (c) { return chip(c.id, c.name, c.count, c.coverUrl, mgrCat === c.id); }).join('') +
        (lib.hasCats ? '<button type="button" class="sp-chip sp-chip-add" data-x="newcat" aria-label="新增表情包分類">＋ 新分類</button>' : '');
      cats.scrollLeft = sl;
      var cb = mgr.querySelector('[data-catbar]');
      cb.innerHTML = '<span>' + esc((mgrCat === 'all' ? '全部的表情包' : catName(mgrCat)) + ' · ' + L.length + ' 張' + (c0 ? whoLabel(c0.id) : '')) + '</span>' +
        (c0 ? '<button type="button" class="sp-link" data-x="cset">設定這包</button>' : '') +
        (lib.hasCats && lib.mine.length ? '<button type="button" class="sp-link" data-x="pick" aria-pressed="' + pickOn + '">' + (pickOn ? '取消選取' : '選取多張') + '</button>' : '');
      const grid=mgr.querySelector('[data-grid]');
      const reset=mgr.lastCategory!==mgrCat || mgr.lastSearch!==mgrQ;
      mgr.lastCategory=mgrCat;
      mgr.lastSearch=mgrQ;
      sheetCells(mgr,grid,L.length,function (i) {
        var s=L[i];
        var sel = pickOn && picked[s.id];
        return '<button type="button" class="sp-cell' + (lib.off[s.id] ? ' sp-off' : '') + (pickOn ? ' sp-pickable' : '') + (sel ? ' sp-picked' : '') + '" data-id="' + esc(s.id) + '"' + (pickOn ? ' aria-pressed="' + (sel ? 'true' : 'false') + '"' : '') + ' aria-label="' + esc(s.name + (s.meaning ? '，' + s.meaning : '') + (lib.off[s.id] ? '，角色不用' : '') + (mgrCat === 'all' && s.catId ? '，分類：' + catName(s.catId) : '')) + '">' +
          thumb(s.url) + '<b>' + esc(s.name) + '</b></button>';
      },'<p class="sp-empty">' + (mgrQ ? '找不到符合的表情包' : c0 ? '這個分類還沒有表情包：按「＋ 上傳到這包」，或在別的分類「選取多張」搬過來' : mgrCat === 'none' ? '每一張都分好類了' : '還沒有表情包，按「＋ 上傳」一次選很多張（GIF、PNG、WebP、JPG 都可以）') + '</p>', '表情包，共 '+L.length+' 張',false,reset);
      var sb = mgr.querySelector('[data-selbar]'), n = Object.keys(picked).length;
      sb.hidden = !pickOn;
      mgr.querySelector('[data-seln]').textContent = '已選 ' + n + ' 張';
    }
    function keepNote() {
      var el = mgr && mgr.querySelector('[data-keep]');
      if (!el || !navigator.storage || !navigator.storage.persisted) return;
      navigator.storage.persisted().then(function (on) {
        if (!mgr) return;
        el.innerHTML = on ? ' 這個瀏覽器已經設定「永久保存」，不會被自動清掉。' : ' <button type="button" class="sp-link" data-x="keep">請瀏覽器永久保存</button>（加到主畫面使用最穩）';
      }).catch(function () {});
    }
    function askKeep() {
      if (!navigator.storage || !navigator.storage.persist) { flash('這個瀏覽器不能設定，建議把網站加到主畫面使用'); return; }
      navigator.storage.persist().then(function (ok) { flash(ok ? '已經設定成永久保存' : '瀏覽器沒有答應：把網站加到主畫面使用最穩'); keepNote(); }).catch(function () { flash('沒辦法設定'); });
    }

    // ---------- 單張：名字、用途、角色用不用、刪除 ----------
    function editSheet(st) {
      if (!st) return;
      var on = !lib.off[st.id];
      var el = overlay('xp-sheet sp-ed', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="sp-pv">' + thumb(st.url) + '<button type="button" class="sp-x" data-x="close" aria-label="取消編輯">取消</button></div>' +
        '<label class="xp-field"><span class="sp-lb">名字</span><input data-n maxlength="16" value="' + esc(st.name) + '" autocomplete="off"></label>' +
        '<label class="xp-field"><span class="sp-lb">什麼時候用（角色看這個挑）</span><input data-m maxlength="40" value="' + esc(st.meaning || '') + '" placeholder="例如：開心到轉圈、想撒嬌的時候" autocomplete="off"></label>' +
        (lib.hasCats ? '<label class="xp-field"><span class="sp-lb">分類</span><span class="sp-selwrap"><select data-c aria-label="這張表情包的分類">' + catOptions(st.catId || '') + '</select></span></label>' +
          (st.catId && catOf(st.catId) ? '<div class="sp-mini"><button type="button" class="sp-link" data-x="cover">' + (catOf(st.catId).cover === st.id ? '已經是「' + esc(catOf(st.catId).name) + '」的封面' : '設成「' + esc(catOf(st.catId).name) + '」的封面') + '</button></div>' : '') : '') +
        '<label class="sp-sw"><span><b>角色也會用這張</b><small>關掉的話只有你自己傳</small></span><input type="checkbox" role="switch" data-on' + (on ? ' checked' : '') + '></label>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="ai">AI 看圖取名</button><button type="button" class="xp-b2 sp-del" data-x="del">刪除</button></div>' +
        '<div class="sp-mini" data-problem role="alert" hidden><p data-message></p><div data-review hidden><div class="xp-row"><button type="button" class="xp-b2" data-x="use">載入最新內容</button><button type="button" class="xp-b2" data-x="keep">保留我的修改</button></div></div></div>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="send">傳這張</button><button type="button" class="xp-go" data-x="save">儲存</button></div></div>', '整理表情包：' + st.name);
      var nIn = el.querySelector('[data-n]'), mIn = el.querySelector('[data-m]'), sw = el.querySelector('[data-on]'), armed = 0;
      var owner = W.draftOwner(), atomic = lib.atomicEdit;
      var path = '/api/stickers/' + encodeURIComponent(st.id);
      var baseline = { name: st.name, meaning: st.meaning || '', off: !on, catId: st.catId || null };
      var cSel = el.querySelector('[data-c]'), saveButton = el.querySelector('[data-x=save]');
      var warning = el.querySelector('[data-problem]'), latest = null, saving = false, namingOne = false;
      function here() { return W.isCurrentProfile() && owner === W.draftOwner() && el.isConnected && !el.__closing; }
      function readFields() {
        return { name: nIn.value.trim(), meaning: mIn.value.trim(), off: !sw.checked,
          catId: cSel ? cSel.value || null : baseline.catId };
      }
      function busy(value, label) {
        saving = value;
        el.setAttribute('aria-busy',String(value));
        el.querySelectorAll('input,select,button').forEach(function (item) { item.disabled = value; });
        saveButton.textContent = value ? (label || '儲存中…') : '儲存';
      }
      function problem(error) {
        warning.hidden = false;
        var msg = error && error.message || '沒有存到，請再試一次';
        if (!atomic) msg += '。舊版逐項儲存，部分修改可能已完成，重試會接著儲存。';
        latest = error && error.status === 409 && error.data && error.data.code === 'sticker_changed' ? error.data.current : null;
        if (latest) {
          var category = latest.catId && catOf(latest.catId);
          msg += '。目前儲存的名字「' + latest.name + '」，用途「' + (latest.meaning || '未填') +
            '」，' + (category ? category.name : latest.catId ? '其他分類' : '未分類') +
            '，' + (latest.off ? '只有你自己傳' : '角色也能使用') + '。';
        }
        warning.querySelector('[data-message]').textContent = msg;
        warning.querySelector('[data-review]').hidden = !latest;
        saveButton.disabled = !!latest;
        if (latest) el.querySelector('[data-x=ai]').disabled = true;
        warning.scrollIntoView({block:'nearest'});
      }
      function review(keep) {
        if (!latest) return;
        var draft = readFields();
        // Only keep fields the user actually changed. Applying the draft
        // still requires a new press of Save against this fresh baseline.
        Object.keys(draft).forEach(function (k) {
          if (!keep || draft[k] === baseline[k]) draft[k] = latest[k];
        });
        Object.assign(st, {name:latest.name, meaning:latest.meaning});
        baseline = latest;
        load(true);
        latest = null;
        nIn.value = draft.name; mIn.value = draft.meaning; sw.checked = !draft.off;
        if (cSel) {
          if (draft.catId && !Array.from(cSel.options).some(function (o) { return o.value === draft.catId; }))
            cSel.add(new Option('其他分類',draft.catId));
          cSel.value = draft.catId || '';
        }
        var cover = el.querySelector('[data-x=cover]');
        if (cover && baseline.catId !== (st.catId || null)) cover.hidden = true;
        warning.hidden = true;
        saveButton.disabled = el.querySelector('[data-x=ai]').disabled = false;
        nIn.focus();
      }
      async function write(changes,expected) {
        if (atomic) {
          var saved = await W.api(path + '/changes',{method:'PUT',body:{ changes:changes, expected:expected }});
          if (!saved || saved.id !== st.id) throw new Error('未能確認結果，請重試');
          return;
        }
        // A previously cached shell may only understand the original APIs.
        // Remember each successful step if the next request fails.
        if ('name' in changes || 'meaning' in changes) {
          var patch = {};
          if ('name' in changes) patch.name = changes.name;
          if ('meaning' in changes) patch.meaning = changes.meaning;
          await W.api(path + '/edit',{method:'PUT',body:patch});
          Object.assign(baseline,patch);
        }
        if ('catId' in changes && here()) {
          await W.api('/api/stickers/move',{body:{ids:[st.id],catId:changes.catId}});
          baseline.catId = changes.catId;
        }
        if ('off' in changes && here()) {
          await W.api(path + '/off',{method:'PUT',body:{off:changes.off}});
          baseline.off = changes.off;
        }
      }
      async function save() {
        if (namingOne || latest || saving || !here()) return;
        var fields = readFields(), changes = {}, expected = {};
        if (!fields.name) { flash('幫它取個名字'); nIn.focus(); return; }
        Object.keys(fields).forEach(function (k) {
          if (fields[k] !== baseline[k]) { changes[k] = fields[k]; expected[k] = baseline[k]; }
        });
        if (!Object.keys(changes).length) { close(el); return; }
        warning.hidden = true;
        busy(true);
        try {
          await write(changes,expected);
        } catch (error) {
          if (here()) { busy(false); problem(error); }
          return;
        }
        if (!here()) return;
        close(el); flash('存好了');
        load(true);
      }
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]');
        if (!b || saving || !here()) return;
        var x = b.getAttribute('data-x');
        if (x === 'use' || x === 'keep') { review(x === 'keep'); return; }
        if (x === 'close') { close(el); return; }
        if (x === 'send') { close(el); sendMine(st); return; }
        if (x === 'cover') {
          W.api('/api/sticker-cats/' + encodeURIComponent(st.catId), { method: 'PUT', body: { cover: st.id } }).then(function (c) { b.textContent = '已經是「' + (c && c.name || '') + '」的封面'; flash('換好封面了'); return load(true); }, function (er) { flash(er && er.message ? er.message : '沒有換成'); });
          return;
        }
        if (x === 'ai') {
          if (namingOne || latest) return;
          namingOne = saveButton.disabled = true;
          var initialName = nIn.value, initialMeaning = mIn.value;
          b.disabled = true; b.textContent = '看圖中…';
          W.api('/api/stickers/' + encodeURIComponent(st.id) + '/describe', { method: 'POST', body: {} }).then(function (r) {
            if (!here()) return;
            if (initialName === nIn.value) nIn.value = r.name;
            if (initialMeaning === mIn.value) mIn.value = r.meaning;
            baseline.name = st.name = r.name; baseline.meaning = st.meaning = r.meaning || ''; load(true);
          }, function (er) { if (here()) flash(er && er.message ? er.message : '沒有成功'); }).then(function () { if (!here()) return; namingOne = saveButton.disabled = b.disabled = false; b.textContent = 'AI 看圖取名'; });
          return;
        }
        if (x === 'del') {
          if (namingOne) return;
          if (Date.now() - armed > 2500) { armed = Date.now(); b.textContent = '再按一次刪除'; return; }
          busy(true,'刪除中…');
          W.api('/api/stickers/' + encodeURIComponent(st.id), { method: 'DELETE' }).then(function () { if (!here()) return; close(el); flash('刪掉了'); return load(true); }, function (er) { if (!here()) return; busy(false); flash(er && er.message ? er.message : '沒有刪掉'); });
          return;
        }
        if (x === 'save') save();
      });
    }

    // ---------- 分類：新增、設定（改名、封面、給誰用、角色用不用、刪除）、排順序、搬表情包 ----------
    function catOptions(sel) {
      return '<option value=""' + (!sel ? ' selected' : '') + '>未分類</option>' + lib.cats.map(function (c) { return '<option value="' + esc(c.id) + '"' + (c.id === sel ? ' selected' : '') + '>' + esc(c.name) + '</option>'; }).join('');
    }
    var chars = null, charsP = null;
    function charList() {
      if (chars) return Promise.resolve(chars);
      if (!charsP) charsP = W.api('/api/characters?view=labels').then(function (r) { chars = (Array.isArray(r) ? r : (r && r.characters) || []).filter(function (c) { return c && c.id; }).map(function (c) { return { id: String(c.id), name: String(c.name || '角色') }; }); return chars; }, function () { chars = []; setTimeout(function () { chars = null; charsP = null; }, 30000); return chars; });
      return charsP;
    }
    function charName(id) { var c = (chars || []).find(function (x) { return x.id === id; }); return c ? c.name : '某個角色'; }
    // 這一包現在給誰用：'' 所有角色、角色 id、'mix' 每張不一樣
    function catWho(id) {
      var L = inCat(id);
      if (!L.length) return '';
      var w = L[0].characterId || '';
      return L.every(function (s) { return (s.characterId || '') === w; }) ? w : 'mix';
    }
    function whoLabel(id) {
      var w = catWho(id);
      if (!chars) charList().then(function () { paintMgr(); paintCats(); });
      return w === 'mix' ? ' · 每張給的角色不一樣' : w ? ' · 只給' + charName(w) : '';
    }
    function input(title, label, val, ph, okT, then) {
      var el = overlay('xp-sheet sp-ask', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div><h3>' + esc(title) + '</h3>' +
        '<label class="xp-field"><span class="sp-lb">' + esc(label) + '</span><input data-n maxlength="' + 12 + '" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" autocomplete="off" enterkeyhint="done"></label>' +
        '<p class="xp-note">最多 12 個字。</p><div class="xp-row"><button type="button" class="xp-b2" data-x="close">取消</button><button type="button" class="xp-go" data-x="ok">' + esc(okT) + '</button></div></div>', title);
      var nIn = el.querySelector('[data-n]'), go = function () {
        var v = String(nIn.value || '').replace(/\s+/g, ' ').trim();
        if (!v) { flash('幫分類取個名字'); nIn.focus(); return; }
        then(Array.from(v).slice(0, 12).join(''), function () { close(el); });
      };
      el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b) return; if (b.getAttribute('data-x') === 'close') close(el); else go(); });
      nIn.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(); } });
      return el;
    }
    function newCat(then) {
      if (!lib.hasCats) { flash('這個版本的資料還不能分類，重新整理後再試'); return; }
      input('新增分類', '分類名字', '', '例：呆貓 1、小貓阿登', '建立', function (name, done) {
        W.api('/api/sticker-cats', { body: { name: name } }).then(function (c) {
          done();
          return load(true).then(function () { flash('建好了「' + c.name + '」：點「＋」把表情包上傳到這包'); if (then) then(c); });
        }, function (er) { flash(er && er.message ? er.message : '沒有建成'); });
      });
    }
    var catSheetEl = null;
    function catSheet(id) {
      var c = catOf(id);
      if (!c || catSheetEl) return;
      var L = inCat(id), who = catWho(id), nOff = L.filter(function (s) { return lib.off[s.id]; }).length, cover = c.cover || '';
      function coverButton(i) {
        if (i===0) return '<button type="button" class="sp-cv" data-x="cov" data-v="" aria-pressed="' + (!cover ? 'true' : 'false') + '" aria-label="封面用第一張（預設）"><span>第一張</span></button>';
        const s=L[i-1];
        return '<button type="button" class="sp-cv" data-x="cov" data-v="' + esc(s.id) + '" aria-pressed="' + (cover === s.id ? 'true' : 'false') + '" aria-label="' + esc('用「' + s.name + '」當封面') + '">' + thumb(s.url) + '</button>';
      }
      var el = catSheetEl = overlay('xp-sheet sp-cset', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="sp-hd"><h3>分類設定</h3><button type="button" class="sp-x" data-x="close">取消</button></div>' +
        '<label class="xp-field"><span class="sp-lb">名字</span><input data-n maxlength="12" value="' + esc(c.name) + '" autocomplete="off"></label>' +
        '<div class="sp-lb sp-gap">封面（面板分頁上的小圖）</div><div class="sp-covs" data-covs>' + (L.length ? '' : '<p class="sp-empty">還沒有表情包，上傳後第一張就是封面</p>') + '</div>' +
        '<label class="xp-field"><span class="sp-lb">給誰用（整包一起改）</span><span class="sp-selwrap"><select data-who aria-label="這包表情包給誰用"><option value="">所有角色共用</option>' + (who === 'mix' ? '<option value="mix" selected>現在每張不一樣（不改）</option>' : '') + '</select></span></label>' +
        '<label class="sp-sw"><span><b>角色也會用這包</b><small>' + (nOff && nOff < L.length ? '現在有 ' + nOff + ' 張角色不用；' : '') + '關掉的話整包只有你自己傳</small></span><input type="checkbox" role="switch" data-on' + (nOff < L.length || !L.length ? ' checked' : '') + '></label>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="left" aria-label="往前排">← 往前</button><button type="button" class="xp-b2" data-x="right" aria-label="往後排">往後 →</button></div>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="up">＋ 上傳到這包</button><button type="button" class="xp-b2 sp-del" data-x="del">刪除分類</button></div>' +
        '<div class="xp-row"><button type="button" class="xp-go" data-x="save">儲存</button></div></div>', '分類設定：' + c.name);
      var sel = el.querySelector('[data-who]'), nIn = el.querySelector('[data-n]'), sw = el.querySelector('[data-on]');
      if (L.length) {
        watchThumbs();
        sheetCells(el,el.querySelector('[data-covs]'),L.length+1,coverButton,'','選擇分類封面',true,true);
      }
      var owner = W.draftOwner(), atomic = lib.atomicCategory, saving = false;
      var prior = L.map(function (s) { return {id:s.id, characterId:s.characterId || null, off:!!lib.off[s.id]}; });
      var roleEdited = false, offEdited = false, pendingRole;
      function here() { return !el.__closing && el.isConnected && W.isCurrentProfile() && owner === W.draftOwner(); }
      sel.disabled = true;
      if (who && who !== 'mix') {
        pendingRole = document.createElement('option');
        pendingRole.value = who;
        pendingRole.textContent = '保留原本的角色';
        sel.appendChild(pendingRole);
        pendingRole.selected = true;
      }
      sel.addEventListener('change', function () { roleEdited = !sel.disabled; });
      sw.indeterminate = nOff > 0 && nOff < L.length;
      sw.addEventListener('change', function () { offEdited = true; });
      chars = null; charsP = null;
      charList().then(function (cs) {
        if (!here()) return;
        cs.forEach(function (ch) {
          if (pendingRole && ch.id === who) {
            pendingRole.textContent = '只給「' + ch.name + '」';
            return;
          }
          var o = document.createElement('option');
          o.value = ch.id; o.textContent = '只給「' + ch.name + '」';
          sel.appendChild(o);
        });
        sel.disabled = saving || !L.length;
      });
      var end = function () { close(el); catSheetEl = null; };
      el.addEventListener('click', function (e) {
        if (saving || !here()) return;
        var b = e.target.closest('[data-x]');
        if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') { end(); return; }
        if (x === 'cov') { cover = b.getAttribute('data-v') || ''; Array.prototype.forEach.call(el.querySelectorAll('.sp-cv'), function (y) { y.setAttribute('aria-pressed', String((y.getAttribute('data-v') || '') === cover)); }); return; }
        if (x === 'left' || x === 'right') { moveCat(id, x === 'left' ? -1 : 1); return; }
        if (x === 'up') { end(); pick(id); return; }
        if (x === 'del') { end(); delCat(id); return; }
        if (x === 'save') {
          var nm = String(nIn.value || '').replace(/\s+/g, ' ').trim(), jobs;
          if (!nm) { flash('幫分類取個名字'); nIn.focus(); return; }
          var patch = {}, expected = {}, assign = roleEdited && sel.value !== 'mix' && sel.value !== who && L.length;
          var toggle = offEdited && prior.some(function (s) { return s.off === sw.checked; });
          if (nm !== c.name) { patch.name = nm; expected.name = c.name; }
          if (cover !== (c.cover || '')) { patch.cover = cover || null; expected.cover = c.cover || null; }
          if (!assign && !toggle && !Object.keys(patch).length) { end(); return; }
          var run = function () {
            if (!here()) throw new Error('已切換帳號，請重新開啟表情包');
            var J = [];
            if (assign) J.push(W.api('/api/sticker-cats/' + encodeURIComponent(id) + '/assign', { method: 'POST', body: { characterId: sel.value || null } }));
            var want = sw.checked;
            if (toggle) prior.forEach(function (s) { if (s.off === want) J.push(W.api('/api/stickers/' + encodeURIComponent(s.id) + '/off', { method: 'PUT', body: { off: !want } })); });
            return Promise.all(J);
          };
          function pending(value) {
            saving = value;
            el.setAttribute('aria-busy', String(value));
            el.querySelectorAll('button,input,select').forEach(function (field) { field.disabled = value; });
            if (!value) sel.disabled = !L.length || !chars;
            b.textContent = value ? '儲存中…' : '儲存';
          }
          pending(true);
          if (atomic) {
            if (assign) patch.characterId = sel.value || null;
            if (toggle) patch.off = !sw.checked;
            if (assign || toggle) expected.members = prior;
            jobs = W.api('/api/sticker-cats/' + encodeURIComponent(id) + '/changes', {
              method:'PUT', body:{changes:patch,expected:expected}
            }).then(function (r) {
              if (!r || r.ok !== true) throw new Error('尚未確認分類修改，請重新核對。');
            });
          } else {
            // Old offline shells keep the original API. Only apply explicit field changes.
            jobs = Object.keys(patch).length ? W.api('/api/sticker-cats/' + encodeURIComponent(id), { method:'PUT', body:patch }).then(run) : run();
          }
          jobs.then(function () {
            if (!here()) return;
            end(); flash('存好了'); return load(true);
          }, function (er) {
            if (!here()) return;
            pending(false);
            flash(er && er.message ? er.message : '沒有存到');
            if (er && (er.status === 404 || er.status === 409)) load(true);
          });
        }
      });
    }
    function moveCat(id, d) {
      var ids = lib.cats.map(function (c) { return c.id; }), i = ids.indexOf(id), j = i + d;
      if (i < 0 || j < 0 || j >= ids.length) { flash(d < 0 ? '已經排在最前面' : '已經排在最後面'); return; }
      ids.splice(i, 1); ids.splice(j, 0, id);
      W.api('/api/sticker-cats/order', { body: { ids: ids } }).then(function () { return load(true); }).then(function () { flash('排好了'); }, function (er) { flash(er && er.message ? er.message : '沒有排成'); });
    }
    // 刪分類：先問；預設表情包移到「未分類」，要連表情包一起刪得再按一次
    function delCat(id) {
      var c = catOf(id);
      if (!c) return;
      var n = inCat(id).length, armed = 0;
      var el = overlay('xp-sheet sp-delc', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="alertdialog"><div class="xp-grab" aria-hidden="true"></div><h3>刪除「' + esc(c.name) + '」？</h3>' +
        '<p class="xp-note sp-center">' + (n ? '這個分類裡有 ' + n + ' 張表情包。' : '這個分類是空的。') + '</p>' +
        (n ? '<div class="xp-row"><button type="button" class="xp-b2" data-x="keep">只刪分類，' + n + ' 張移到「未分類」</button></div><div class="xp-row"><button type="button" class="xp-b2 sp-del" data-x="all">連 ' + n + ' 張表情包一起刪除</button></div>' :
          '<div class="xp-row"><button type="button" class="xp-b2 sp-del" data-x="keep">刪除分類</button></div>') +
        '<div class="xp-row"><button type="button" class="xp-go" data-x="close">不要刪</button></div></div>', '刪除分類');
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]');
        if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') { close(el); return; }
        if (x === 'all' && Date.now() - armed > 3000) { armed = Date.now(); b.textContent = '再按一次：' + n + ' 張會真的刪掉'; return; }
        W.api('/api/sticker-cats/' + encodeURIComponent(id) + (x === 'all' ? '?stickers=delete' : ''), { method: 'DELETE' }).then(function (r) {
          close(el);
          if (mgrCat === id) mgrCat = 'all';
          if (inst.state.stkTab === 'cat:' + id) inst.setState({ stkTab: 'mine' });
          flash(x === 'all' ? '刪掉了「' + c.name + '」和裡面 ' + ((r && r.deleted) || 0) + ' 張' : '刪掉了「' + c.name + '」' + (r && r.moved ? '，' + r.moved + ' 張移到「未分類」' : ''));
          return load(true);
        }, function (er) { flash(er && er.message ? er.message : '沒有刪掉'); });
      });
    }
    // 管理分類：排順序、設定、新增
    var catsEl = null;
    function openCats() {
      if (catsEl) return;
      catsEl = overlay('xp-sheet sp-catl', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="sp-hd"><h3>管理分類</h3><button type="button" class="sp-x" data-x="close">完成</button></div>' +
        '<p class="xp-note">表情包面板上的分頁照這裡的順序排。長按面板上的分類分頁也可以打開設定。</p><div class="sp-clist" data-list></div>' +
        '<div class="xp-row"><button type="button" class="xp-go" data-x="new">＋ 新增分類</button></div></div>', '管理分類');
      catsEl.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]');
        if (!b) return;
        var x = b.getAttribute('data-x'), id = b.getAttribute('data-id');
        if (x === 'close') { close(catsEl); catsEl = null; return; }
        if (x === 'new') { newCat(); return; }
        if (x === 'cup' || x === 'cdown') { moveCat(id, x === 'cup' ? -1 : 1); return; }
        if (x === 'cset') catSheet(id);
      });
      paintCats();
    }
    function paintCats() {
      if (!catsEl) return;
      if (lib.cats.length) watchThumbs();
      var n = lib.cats.length;
      catsEl.querySelector('[data-list]').innerHTML = n ? lib.cats.map(function (c, i) {
        return '<div class="sp-crow">' + thumb(c.coverUrl) + '<span><b>' + esc(c.name) + '</b><small>' + c.count + ' 張' + esc(whoLabel(c.id)) + '</small></span>' +
          '<button type="button" class="sp-ib" data-x="cup" data-id="' + esc(c.id) + '"' + (i === 0 ? ' disabled' : '') + ' aria-label="' + esc('「' + c.name + '」往前') + '">↑</button>' +
          '<button type="button" class="sp-ib" data-x="cdown" data-id="' + esc(c.id) + '"' + (i === n - 1 ? ' disabled' : '') + ' aria-label="' + esc('「' + c.name + '」往後') + '">↓</button>' +
          '<button type="button" class="sp-ib sp-ibt" data-x="cset" data-id="' + esc(c.id) + '" aria-label="' + esc('「' + c.name + '」的設定') + '">設定</button></div>';
      }).join('') : '<p class="sp-empty">還沒有分類。建一個像「呆貓 1」的分類，把表情包分好，面板上就會多一個有封面的分頁。</p>';
    }
    // 把選好的幾張搬到某個分類
    function moveSheet(ids, then) {
      var el = overlay('xp-sheet sp-move', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div><h3>' + ids.length + ' 張移到哪裡？</h3>' +
        '<div class="sp-clist">' + [{ id: '', name: '未分類', coverUrl: '' }].concat(lib.cats).map(function (c) {
          return '<button type="button" class="sp-crow sp-cbtn" data-x="to" data-id="' + esc(c.id) + '">' + thumb(c.coverUrl) + '<span><b>' + esc(c.name) + '</b>' + (c.id ? '<small>' + c.count + ' 張</small>' : '') + '</span></button>';
        }).join('') + '</div>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="new">＋ 新分類</button><button type="button" class="xp-go" data-x="close">取消</button></div></div>', '移到分類');
      var busy = false, owner = W.draftOwner();
      var here = function () { return W.isCurrentProfile() && owner === W.draftOwner() && el.isConnected && !el.__closing; };
      var go = function (cid, nm) {
        if (busy || !here()) return;
        busy = true;
        el.setAttribute('aria-busy','true');
        el.querySelectorAll('button').forEach(function (b) { b.disabled=true; });
        W.api('/api/stickers/move', { body: { ids: ids, catId: cid || null } }).then(function (r) {
          if (!here()) return;
          if (!r || r.ok !== true || !Number.isSafeInteger(r.moved) || r.moved<0)
            throw new Error('無法確認移動結果，請重新核對分類。');
          close(el);
          flash(r.moved ? '已將 ' + r.moved + ' 張移到「' + nm + '」' : '選取的表情包已不存在。');
          if (then) then();
          return load(true);
        }).catch(function (er) {
          if (!here()) return;
          busy = false;
          el.setAttribute('aria-busy','false');
          el.querySelectorAll('button').forEach(function (b) { b.disabled=false; });
          flash(er && er.message ? er.message : '沒有搬成');
        });
      };
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]');
        if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') { close(el); return; }
        if (x === 'new') { newCat(function (c) { go(c.id, c.name); }); return; }
        if (x === 'to') { var id = b.getAttribute('data-id') || ''; go(id, catName(id)); }
      });
    }

    // ---------- 樣式 ----------
    if (!document.getElementById('sp-css')) {
      var css = document.createElement('style');
      css.id = 'sp-css';
      css.textContent =
        '.sp-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden;margin:6px 2px 10px}.sp-bar i{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(90deg,#FF9FCF,#9D8CFF);transition:width .25s}' +
        '.sp-prog .xp-row{flex-wrap:wrap}.sp-prog .xp-row button{min-width:100px}.sp-prog [data-stop]:disabled{opacity:.65}' +
        '.sp-sub{margin:0 2px;text-align:center;font-size:13px;color:#C9D6F5;font-variant-numeric:tabular-nums}.sp-fail{margin:8px 2px 0;font-size:12px;line-height:18px;color:#FFB3C1}' +
        '.sp-hd{display:flex;align-items:center;gap:8px}.sp-hd h3{flex:1;text-align:left!important;margin:0!important}.sp-x{height:36px;padding:0 14px;border:0;border-radius:18px;font-weight:800;font-size:13.5px;background:rgba(255,255,255,.1)}' +
        '.sp-cnt{margin:6px 2px 0;font-size:12.5px;color:#A9B6D6}.sp-acts{margin-top:10px}' +
        '.sp-mgr .xp-panel{display:flex;flex-direction:column;overscroll-behavior-y:contain}.sp-mgr .xp-panel>*{flex:none;min-width:0}.sp-mgr .xp-panel>.sp-grid{flex-shrink:1;min-height:196px}' +
        '.sp-rack{grid-column:1/-1;display:grid;flex:none;align-content:start;justify-content:start;gap:8px;overflow-anchor:none}.sp-grid,.sp-covs{overflow-anchor:none}.sp-grid{font-size:11px}.sp-rack .sp-cell{min-width:0}.sp-rack .sp-cell b{line-height:1.35}' +
        '.sp-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px;max-height:46vh;overflow-y:auto;overscroll-behavior-y:auto;padding:2px}' +
        '.sp-cell{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 6px;border:0;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);transition:transform .15s}' +
        '.sp-cell:active{transform:scale(.94)}.sp-cell i{display:block;width:58px;height:58px;background:center/contain no-repeat}.sp-cell b{max-width:100%;font-size:11px;font-weight:700;color:#D8E2FA;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
        '.sp-cell.sp-off{opacity:.45}.sp-cell.sp-off b::after{content:" ・自用"}.sp-empty{grid-column:1/-1;margin:18px 0;text-align:center;font-size:13px;color:#A9B6D6}' +
        '.sp-link{border:0;padding:0;background:none;color:#9FCAFF;font-weight:800;text-decoration:underline;text-underline-offset:3px;font-size:12px}' +
        '.sp-pv>.sp-x{position:absolute;right:0;top:0;height:44px}.sp-pv{position:relative;display:flex;justify-content:center;margin:2px 0 6px}.sp-pv i{display:block;width:132px;height:132px;background:center/contain no-repeat;border-radius:20px}' +
        '.sp-lb{display:block;margin:0 4px 6px;font-size:12px;font-weight:700;color:#A9B6D6}' +
        '.sp-sw{display:flex;align-items:center;gap:12px;margin-top:12px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.06)}.sp-sw span{flex:1}.sp-sw b{display:block;font-size:14px}.sp-sw small{display:block;font-size:12px;color:#A9B6D6}' +
        '.sp-sw input{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:50px;height:30px;margin:0;border-radius:15px;background:rgba(255,255,255,.18);transition:background .25s;cursor:pointer}' +
        '.sp-sw input::after{content:"";position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.3,1.3,.5,1)}' +
        '.sp-sw input:checked{background:#34C759}.sp-sw input:checked::after{transform:translateX(20px)}.sp-del{color:#FFB3C1}' +
        '.sp-freq{margin-top:12px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.05)}.sp-freq .sp-lb{margin:0 2px 8px}.sp-freq .sp-lb::after{content:attr(data-sub);display:block;margin-top:2px;font-weight:600;color:#7F8DB2}' +
        '.sp-chips{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.sp-chips button{height:34px;border:0;border-radius:17px;background:rgba(255,255,255,.08);color:#C9D6F5;font-weight:800;font-size:13px}' +
        '.sp-chips button[aria-checked="true"]{background:linear-gradient(110deg,rgba(143,184,255,.5),rgba(255,159,207,.45));color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}' +
        '.sp-acts{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sp-acts button{min-width:0;padding:0 8px;white-space:nowrap}' +
        /* 分類 */
        '.sp-cath{display:flex;align-items:center;justify-content:space-between;margin-top:14px}.sp-cath .sp-lb{margin:0 2px}' +
        '[data-stk-error]::before{content:"未載入";font:12px/1.4 sans-serif;font-style:normal;opacity:.8;display:block;text-align:center}' +
        '.sp-cats{display:flex;gap:6px;overflow-x:auto;padding:8px 2px 4px;scrollbar-width:none;overscroll-behavior-x:contain}.sp-cats::-webkit-scrollbar{display:none}' +
        '.sp-chip{flex:none;display:flex;align-items:center;gap:6px;height:44px;max-width:170px;padding:0 12px;border:0;border-radius:22px;background:rgba(255,255,255,.08);color:#C9D6F5;font-weight:800;font-size:13px;box-shadow:inset 0 0 0 1px rgba(190,215,255,.12)}' +
        '.sp-chip span{overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.sp-chip em{font-style:normal;font-weight:700;font-size:11.5px;opacity:.7;font-variant-numeric:tabular-nums}' +
        '.sp-chip-ic{padding-left:6px}.sp-chip i{flex:none;width:32px;height:32px;border-radius:10px;background:center/contain no-repeat}' +
        '.sp-chip[aria-selected="true"]{background:linear-gradient(110deg,rgba(143,184,255,.5),rgba(255,159,207,.45));color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}' +
        '.sp-chip-add{background:none;border:1px dashed rgba(190,215,255,.4);box-shadow:none;color:#9FCAFF}' +
        '.sp-catbar{display:flex;align-items:center;gap:12px;margin:8px 2px 0;min-height:24px;font-size:12.5px;color:#A9B6D6}.sp-catbar span{flex:1;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.sp-catbar .sp-link{flex:none;min-height:32px}' +
        '.sp-cell.sp-pickable{position:relative}.sp-cell.sp-pickable::after{content:"";position:absolute;top:6px;right:6px;width:18px;height:18px;border-radius:50%;box-shadow:inset 0 0 0 2px rgba(255,255,255,.55);background:rgba(0,0,0,.2)}' +
        '.sp-cell.sp-picked{background:rgba(143,184,255,.22);box-shadow:inset 0 0 0 2px #9FCAFF}.sp-cell.sp-picked::after{background:#9FCAFF;box-shadow:none}' +
        '.sp-selbar{position:sticky;bottom:-18px;display:flex;align-items:center;gap:8px;margin:10px -16px -18px;padding:10px 16px 14px;background:linear-gradient(180deg,rgba(20,24,40,.6),rgba(20,24,40,.98) 30%)}.sp-selbar[hidden]{display:none}.sp-selbar span{flex:1;font-size:13px;font-weight:800}.sp-selbar .xp-b2{flex:none;padding:0 14px}.sp-selbar .xp-go{flex:none;padding:0 16px}' +
        '.sp-selwrap{display:block;position:relative}.sp-selwrap::after{content:"";position:absolute;right:16px;top:50%;width:8px;height:8px;margin-top:-6px;border-right:2px solid #A9B6D6;border-bottom:2px solid #A9B6D6;transform:rotate(45deg);pointer-events:none}' +
        '.sp-selwrap select{width:100%;height:46px;padding:0 40px 0 14px;border:0;border-radius:15px;outline:0;font:inherit;font-size:15px;color:#F2F3F7;background:rgba(255,255,255,.07);box-shadow:inset 0 0 0 1px rgba(190,215,255,.14);-webkit-appearance:none;appearance:none}.sp-selwrap select option{color:#111;background:#fff}' +
        '.sp-mini{margin:8px 4px 0}.sp-mini .sp-link{font-size:12.5px;min-height:32px}.sp-gap{margin-top:14px!important}.sp-center{text-align:center}' +
        '.sp-covs{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 6px;scrollbar-width:none}.sp-covs::-webkit-scrollbar{display:none}' +
        '.sp-cv{flex:none;width:56px;height:56px;padding:4px;border:0;border-radius:14px;background:rgba(255,255,255,.05);box-shadow:inset 0 0 0 1px rgba(190,215,255,.12);display:flex;align-items:center;justify-content:center}.sp-cv i{display:block;width:44px;height:44px;background:center/contain no-repeat}.sp-cv span{font-size:11.5px;font-weight:800;color:#C9D6F5}' +
        '.sp-cv[aria-pressed="true"]{box-shadow:inset 0 0 0 2.5px #FF9FCF;background:rgba(255,159,207,.14)}' +
        '.sp-clist{display:grid;gap:8px;margin-top:10px;max-height:52vh;overflow-y:auto;overscroll-behavior:contain}' +
        '.sp-crow{display:flex;align-items:center;gap:10px;min-height:56px;padding:6px 8px;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(190,215,255,.1);text-align:left;width:100%;border:0;box-sizing:border-box}' +
        '.sp-crow i{flex:none;width:40px;height:40px;border-radius:12px;background:center/contain no-repeat}.sp-crow span{flex:1;min-width:0}.sp-crow b{display:block;font-size:14px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}.sp-crow small{display:block;font-size:12px;color:#A9B6D6;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
        '.sp-ib{flex:none;min-width:44px;height:44px;border:0;border-radius:14px;background:rgba(255,255,255,.08);font-size:16px;font-weight:800}.sp-ib:disabled{opacity:.3}.sp-ibt{font-size:13px;padding:0 12px}' +
        '.xp-ov .sp-cath .sp-link,.xp-ov .sp-catbar .sp-link,.xp-ov .sp-mini .sp-link{font-size:13px;color:#9FCAFF}.xp-ov .sp-del{color:#FFB3C1}';
      document.head.appendChild(css);
    }
  });
})();
