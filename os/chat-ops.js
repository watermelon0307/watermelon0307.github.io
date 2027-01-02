/* WARMTH OS 聊天：基本操作補完（os/chat-ops.js，與 chat-menu.js 共用就緒通知）
   - 引用：點泡泡、往左拖泡泡（從氣泡上開始拖才算；空白處左滑仍是心情面板、右滑仍是記憶館）、長按「引用」；
     「選取引用」只引用其中一段（點句子選範圍，或直接用手指選字）；多選後一次引用好幾則（最多 5 則）。
   - 引用框：顯示是誰說的；點一下跳回原文並短暫高亮（原文太舊沒載入就往前載；撤回／刪除的顯示「原訊息已撤回／已刪除」）。
   - 多選：引用、逐則轉發、合併轉發、收藏、聊天截圖、刪除。
   - 訊息詳情：時間、發送者、類型、字數、模型、虹幣（核對本機對話輪次和回覆版本）、版本、記憶狀態。
   - 記憶標記（記住這句、取消記住）、不納入記憶、繼續生成。
   - 聊天截圖：選幾則生成長圖，可換配色、顯示時間、顯示名字；下載或分享。
   所有基本操作都免費，不分會員等級。後端路由在 index.app.js：GET /api/messages/:id、POST /flag、/remember、/turns/:id/continue。
   教學系統（yw-tutorial.js）從這裡收到事件：window 'yw-tut' { ev: 'quoted_message_sent' … }。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt) return;

  W.adapt('Main', function (inst) {
    if (!inst || inst.__xo) return;
    // 選單開放前裝好所有動作。兩種腳本載入順序皆可，不輪詢。
    if (inst.__xmApi && W.root()) setup();
    else inst.__onChatMenuReady = setup;

    function setup() {
      inst.__xo = true;
      var X = inst.__xmApi, root = W.root(), esc = X.esc, flash = X.flash, api = W.api;
      // 引用框的毛玻璃只給看得見的：捲到畫面附近才掛上 data-see（chat-ops.css 靠它開 backdrop-filter），捲走就拿掉。
      // 毛玻璃每一格捲動都要重算背後的畫面；翻了很多舊訊息時，畫面外的幾十個引用框不該一起算。
      // 不支援 IntersectionObserver 的瀏覽器：全部照舊都是毛玻璃。
      (function glassInView() {
        var io = null, box = null;
        function see(el, on) { if (on) { if (!el.hasAttribute('data-see')) el.setAttribute('data-see', ''); } else if (el.hasAttribute('data-see')) el.removeAttribute('data-see'); }
        function scan() {
          var list = document.getElementById('msglist'); if (!list) return;
          if (list !== box) { if (io) io.disconnect(); box = list; io = window.IntersectionObserver ? new IntersectionObserver(function (l) { l.forEach(function (e) { see(e.target, e.isIntersecting); }); }, { root: list, rootMargin: '240px 0px' }) : null; }
          var l = list.querySelectorAll('.xq-out');
          for (var i = 0; i < l.length; i++) { var el = l[i]; if (el.__xqIo === io && io) continue; el.__xqIo = io; if (io) io.observe(el); else see(el, true); }
        }
        var t = 0, soon = function () { if (!t) t = setTimeout(function () { t = 0; scan(); }, 60); };
        try { new MutationObserver(soon).observe(root, { childList: true, subtree: true }); } catch (e) { /* 略過 */ }
        scan();
      })();
      const motion=window.WarmthMotion;
      function tut(ev, d) {
        try { window.dispatchEvent(new CustomEvent('yw-tut', { detail: Object.assign({ ev: ev }, d || {}) })); } catch (e) { /* 略過 */ }
        try { if (window.top !== window && window.top.YWTutorial) window.top.YWTutorial.emit(ev, d); } catch (e) { /* 跨來源就算了 */ }
      }
      function scale() { try { return inst.scale ? inst.scale() || 1 : 1; } catch (e) { return 1; } }
      function cssId(s) { return String(s).replace(/["\\]/g, '\\$&'); }
      function nameOf(sender, ch) { return sender === 'user' || sender === 'me' ? '你' : (ch && ch.name) || 'TA'; }
      function full(ts) { var d = new Date(ts || Date.now()); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') + ':' + String(d.getSeconds()).padStart(2, '0'); }
      function hm(ts) { var d = new Date(ts || Date.now()); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); }
      function labelOf(m) {
        var t = X.textOf(m);
        if (m.pic) return (m.vid ? '［影片］' : '［照片］') + (t ? ' ' + t : '');
        if (m.voice) return '［語音］' + (t || (m.voice.noText ? '沒有轉成文字' : ''));
        if (m.type === 'stk') return '［表情］' + (m.stkName || '');
        if (m.type === 'rp') return '［紅包］' + (m.note || '');
        if (m.type === 'tf') return '［轉帳 ' + (m.amt || 0) + ' 元］';
        if (m.card) return '［卡片］' + (m.card.content || '');
        return t;
      }
      function focusDraft() {
        const turn=X.roomTurn();
        setTimeout(function () {
          if (turn===X.roomTurn() && inst.state.view==='chat' && !X.sheet()) document.getElementById('draft')?.focus();
        },60);
      }

      // ================= 畫面資料：引用框（誰說的、選取的一段、多重、撤回） =================
      var prev = inst.renderVals;
      inst.renderVals = function () {
        var v = prev.apply(this, arguments);
        try {
          var s = inst.state, list = X.thread(s.who), ch = X.chOf(s.who);
          if (v && Array.isArray(v.msgs)) v.msgs.forEach(function (vm, i) {
            var m = list[i];
            if (!vm || !m) return;
            if (m.q) {
              var q = m.q;
              vm.hasQuote = true;
              vm.xqId = q.id || '';
              vm.xqWho = q.gone ? '' : q.n > 1 ? q.n + ' 則訊息' : nameOf(q.sender === 'npc' ? 'char' : q.sender || (m.from === 'me' ? 'char' : 'user'), ch);
              vm.quote = q.gone ? (q.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除') : String(q.part ? '「' + q.part + '」' : q.text || m.quote || '［訊息］');
              vm.xqCls = [q.gone ? 'xq-gone' : '', q.part ? 'xq-part' : '', q.n > 1 ? 'xq-multi' : '', q.by === 'ai' ? 'xq-ai' : ''].join(' ').replace(/\s+/g, ' ').trim();
              vm.xqAria = '引用' + (vm.xqWho ? vm.xqWho + '：' : '') + vm.quote + (q.gone ? '' : '（點一下跳到原訊息）');
            }
            if (typeof vm.pick === 'function' && !vm.__xoPick) {
              var o = vm.pick;
              vm.pick = function () {
                if (multiOn()) { toggle(String(m.id)); return; }
                o();
                var r = inst.state.replyTo;
                if (r) inst.setState({ replyTo: Object.assign({}, r, { sender: m.from === 'me' ? 'user' : 'npc', full: r.text, part: '', sids: null }) });
              };
              vm.__xoPick = true;
            }
          });
        } catch (e) { console.warn('[chat-ops]', e); }
        if (multi) rowsChanged();
        return v;
      };

      // 新手教學：打開角色資料卡（聊天室頂端的頭像）
      root.addEventListener('click', function (e) { var b = e.target.closest && e.target.closest('button[aria-label$="的資料卡"]'); if (b && root.contains(b)) tut('profile_opened'); }, true);
      // ================= 原文定位：點引用框跳回原訊息 =================
      root.addEventListener('click', function (e) {
        var b = e.target.closest && e.target.closest('.xq');
        if (!b || !root.contains(b) || multiOn()) return;
        e.stopPropagation(); e.preventDefault();
        var sid = b.getAttribute('data-xq'), m = X.msgById(inst.state.who, b.getAttribute('data-xqk'));
        if (m && m.q && m.q.gone) { flash(m.q.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除'); return; }
        if (m && m.q && m.q.n > 1) { multiPeek(m); return; }
        if (sid) jump(sid);
      }, true);
      function findSid(key, sid) { var l = X.thread(key); for (var i = 0; i < l.length; i++) if (String(l[i].sid) === String(sid)) return l[i]; return null; }
      // 要捲到某一則之前先解除「停在最新」，不然約半秒後會被拉回最新（搜尋結果、聊天日曆、引用原文都走這裡）
      function unstick() { try { return W.chatScroll?.release?.(); } catch (e) { /* 略過 */ } }
      function scrollToEl(el) {
        var list = document.getElementById('msglist'); if (!list) { el.scrollIntoView({ block: 'center' }); return; }
        var k = scale(), r = el.getBoundingClientRect(), lr = list.getBoundingClientRect();
        var to = list.scrollTop + ((r.top - lr.top) - (lr.height / 2 - r.height / 2)) / k;
        list.scrollTop = Math.max(0, to);
      }
      // One navigation owns the visual marker and its expiry. Stop an
      // older lookup on a second jump, including to the very same bubble.
      let highlight, jumpTurn = 0, jumpFrame = 0, seekTimer = 0, clearTimer = 0;
      function stopJump() {
        ++jumpTurn;
        if (jumpFrame) cancelAnimationFrame(jumpFrame);
        clearTimeout(seekTimer);
        clearTimeout(clearTimer);
        jumpFrame = seekTimer = clearTimer = 0;
        highlight?.classList.remove('xo-flash');
        highlight = null;
      }
      function hilite(el, turn) {
        highlight = el;
        el.classList.add('xo-flash');
        // Count the dwell from a visible frame, even if the initial
        // commit or a large virtual list held the main thread.
        jumpFrame = requestAnimationFrame(() => {
          if (turn !== jumpTurn) return;
          jumpFrame = 0;
          clearTimer = setTimeout(() => {
            if (turn === jumpTurn) stopJump();
          }, 1900);
        });
      }
      document.addEventListener('wos:chat-commit',stopJump);
      function jump(sid, o) {
        o = o || {};
        var key = o.who || inst.state.who, hit = findSid(key, sid);
        if (inst.state.who !== key || inst.state.view !== 'chat') return;
        stopJump();
        const turn = jumpTurn;
        const id = inst.__live?.convOf?.[key]?.id;
        let canScroll = unstick(), reader;
        const currentSheet = () => !o.fromSearch || (reader ? X.sheet()===reader : o.fromSearch());
        const active = () => turn === jumpTurn && activeSelection && currentSheet() && (!o.here || o.here()) && inst.state.who === key && inst.state.view === 'chat' &&
          id === inst.__live?.convOf?.[key]?.id && W.isCurrentProfile?.() !== false &&
          (typeof canScroll !== 'function' || canScroll());
        function preview() { if (active()) peek(sid, id, active, o.original, el => { reader=el; }); }
        function go(m, tries = 0) {
          if (!active()) return;
          jumpFrame = requestAnimationFrame(() => {
            jumpFrame = 0;
            if (!active()) return;
            const list = document.getElementById('msglist');
            const el = list?.querySelector('[data-xmid="' + cssId(m.id) + '"]');
            const row = el?.closest('.cr-row') || el;
            if (row && row.getClientRects().length && list.clientHeight) {
              canScroll = unstick();
              scrollToEl(row);
              hilite(row, turn);
              tut('jumped_to_quote');
              return;
            }
            const place = list?.querySelector('[data-window-mid="' + cssId(inst.__pics ? inst.__pics.rowOf(key, m.id) : m.id) + '"]');
            if (place && list.clientHeight) { canScroll = unstick(); scrollToEl(place); }
            if (tries < 5) {
              seekTimer = setTimeout(() => go(m, tries + 1), 140);
            } else if (m.from === 'sys' && m.recalled) flash('原訊息已撤回');
            else preview();
          });
        }
        if (hit) { if (hit.from === 'sys' && hit.recalled) { flash('原訊息已撤回'); return; } go(hit); return; }
        if (!inst.__loadUntil) { preview(); return; }
        flash('往前找原訊息…');
        inst.__loadUntil(key, sid, o.original ? 3 : 40, active).then(function (ok) {
          if (!active()) return;
          const m = findSid(key, sid);
          if (ok && m) go(m); else preview();
        }, preview);
      }
      // 聊天室裡找不到（很久以前、或在別的版本裡）：直接讀那一則給你看
      // A private Home preview must not outlive its source or the visible
      // conversation. The sheet already aborts searchRequest on any close.
      function reviewOriginal(el,ticket,active) {
        const controller=new AbortController(),signal=controller.signal;
        el.searchRequest=controller;
        let timer;
        function dismiss(){
          if(signal.aborted)return;
          X.closeSheet();
          el.remove();
        }
        const visible=W.onVisibility(show=>{ if(!show)dismiss(); });
        const stop=()=>{clearTimeout(timer);visible();};
        if(signal.aborted)stop();
        else signal.addEventListener('abort',stop,{once:true});
        async function check(){
          if(signal.aborted)return false;
          clearTimeout(timer);
          try{
            const state=await api('/api/core/find',{body:{op:'check',tokens:[ticket]},signal});
            if(signal.aborted)return false;
            if(active()&&state.current){
              clearTimeout(timer);
              timer=setTimeout(check,1500);
              return true;
            }
          }catch{}
          if(!signal.aborted){
            dismiss();
            flash(window.WarmthI18n?.t('find.expired')||'結果已變動，請重新搜尋。');
          }
          return false;
        }
        timer=setTimeout(check,1500);
        return check;
      }
      function peek(sid, id, active, original, opened) {
        (original ? original() : api('/api/messages/' + encodeURIComponent(sid))).then(function (r) {
          if (!active()) return;
          if (r && (!id || r.conversationId !== id)) { flash('找不到目前對話中的原訊息'); return; }
          if (!r || r.gone) { flash(r && r.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除'); return; }
          var ch = X.chOf(inst.state.who);
          let review;
          const view=X.openSheet('<div class="xm-peek"><b>' + esc(nameOf(r.sender, ch)) + ' · ' + esc(full(r.createdAt)) + '</b><p class="xo-long">' + esc(r.text || r.content || '') + '</p></div>' +
            '<p class="xm-note">'+(original?'已從這段對話找回原文。':'這則不在目前的聊天畫面裡（可能是另一個回覆版本，或比較久以前）。')+'</p>' +
            '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">關閉</button><button type="button" class="xm-btn" data-xm="cp">複製</button><button type="button" class="xm-btn p" data-xm="q">引用</button></div>', '原訊息', async function (k) {
              if(review&&!(await review()))return;
              if (!active()) { X.closeSheet(); return; }
              if (k === 'cp') { X.closeSheet(); X.copyText(r.text || r.content || ''); }
              if (k === 'q') { X.closeSheet(); inst.setState({ replyTo: { text: String(r.text || '').slice(0, 120), who: nameOf(r.sender, ch) === '你' ? '自己' : nameOf(r.sender, ch), sid: r.id, sender: r.sender === 'user' ? 'user' : 'npc', full: r.text } }); focusDraft(); }
            });
          opened(view);
          if(original)review=reviewOriginal(view,r.review,active);
        }, function (e) { if (active()) flash('找不到原訊息：' + (e && e.message || '')); });
      }
      function multiPeek(m) {
        var ch = X.chOf(inst.state.who), all = (m.q && m.q.all) || [];
        X.openSheet('<div class="xm-peek"><b>一次引用了 ' + all.length + ' 則</b><p>點一則跳回原文</p></div><div class="xm-results">' + all.map(function (q) {
          return '<button type="button" class="xm-hit" data-xm="j" data-id="' + esc(q.id) + '"' + (q.gone ? ' disabled' : '') + '><span><b>' + esc(nameOf(q.sender, ch)) + '</b><em>' + (q.at ? esc(full(q.at)) : '') + '</em></span><p>' + esc(q.gone ? (q.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除') : q.part || q.text) + '</p></button>';
        }).join('') + '</div>', '引用的訊息', function (k, b) { if (k === 'j') { X.closeSheet(); jump(b.getAttribute('data-id')); } });
      }

      // ================= 往左拖泡泡＝引用 =================
      var sq = null, sqIcon = null;
      function icon() {
        if (sqIcon) return sqIcon;
        sqIcon = document.createElement('div'); sqIcon.className = 'xo-swq'; sqIcon.setAttribute('aria-hidden', 'true');
        sqIcon.innerHTML = X.ico(X.IC.quote);
        root.appendChild(sqIcon); return sqIcon;
      }
      const returning=new WeakMap();
      root.addEventListener('pointerdown', function (e) {
        if (sq?.on || motion?.gestures(e.target)===false || multiOn() || inst.state.view !== 'chat' || e.button>0 || e.isPrimary===false) return;
        const el=e.target.closest?.('[data-xmid]');
        if (!el || !root.contains(el) || el.closest('.xm-sheet,.xp-ov,.xo-bar,.pk-deck,.xp-meta')) return;
        sq={x0:e.clientX,y0:e.clientY,id:e.pointerId,el,row:el.closest('.cr-row') || el,k:scale(),
          pointer:motion?.pointer(e),mid:el.dataset.xmid,who:inst.state.who,turn:X.roomTurn()};
      }, true);
      root.addEventListener('pointermove', function (e) {
        if (!sq || e.pointerId!==sq.id) return;
        sq.pointer?.move(e);
        const k=sq.k,dx=(e.clientX-sq.x0)/k,dy=(e.clientY-sq.y0)/k;
        if (!sq.on) {
          if (dx>9 || (Math.abs(dy)>12 && Math.abs(dy)>Math.abs(dx))) { sq=null; return; }
          if (dx>=-9 || Math.abs(dx)<=Math.abs(dy)*1.15) return;
          sq.on=true; X.suppress(700);
          try { window.getSelection()?.removeAllRanges(); sq.el.setPointerCapture(e.pointerId); } catch {}
          // Re-grab at the visible position if a previous release is still settling.
          const previous=returning.get(sq.row);
          sq.start=previous?.playState==='running' ? parseFloat(getComputedStyle(sq.row).translate)||0 : 0;
          previous?.cancel();
          const r=sq.row.getBoundingClientRect(), rr=root.getBoundingClientRect(), ic=icon();
          ic.style.top=((r.top-rr.top+r.height/2)/k-17)+'px';
          ic.classList.add('on');
        }
        inst.sg=null;
        // A re-grab inherits position, never the previous quote threshold.
        const raw=Math.min(0,sq.start*Math.max(0,1-Math.abs(dx)/58)+dx);
        const d=sq.dx=raw>=-58 ? raw : -58+(motion?.rubber(raw+58,30) ?? Math.max(-30,raw+58));
        sq.row.style.translate=d+'px 0';
        const ready=d<=-58;
        icon().style.setProperty('--k', String(Math.min(1,-d/58)));
        if (ready && !sq.buzz) motion?.haptic();
        sq.buzz=ready;
        sq.el.classList.toggle('wm-quote',ready);
        icon().classList.toggle('ready',ready);
      }, true);
      function sqEnd(e) {
        if (!sq || e.pointerId!==sq.id || (e.type==='lostpointercapture' && e.target!==sq.el)) return;
        const s=sq; sq=null;
        if (!s.on) return;
        X.suppress(450);
        s.row.style.translate='';
        s.el.classList.remove('wm-quote');
        sqIcon?.classList.remove('on','ready');
        const vx=(s.pointer?.speed(e).vx || 0)/s.k;
        const a=motion?.animate(s.row,[{translate:s.dx+'px 0'},{translate:'0 0'}],'refresh',
          {easing:motion.easing(motion.release(vx,-s.dx,'refresh'))});
        if (a) returning.set(s.row,a);
        if (e.type==='pointerup' && s.dx<=-58 && s.turn===X.roomTurn() && inst.state.view==='chat' &&
            inst.state.who===s.who && s.el.isConnected && s.el.dataset.xmid===s.mid &&
            !X.sheet() && !multiOn() && motion?.gestures()!==false) quoteLocal(s.mid);
      }
      root.addEventListener('pointerup', sqEnd, true);
      root.addEventListener('pointercancel', sqEnd, true);
      root.addEventListener('lostpointercapture',sqEnd,true);
      document.addEventListener('wos:hidden',()=>{ if (sq) sqEnd({pointerId:sq.id,type:'pointercancel'}); });
      function quoteLocal(id, part) {
        var who = inst.state.who, m = X.msgById(who, id), ch = X.chOf(who);
        if (!m) return;
        if (!m.sid || !/^m_/.test(String(m.sid))) { flash('這則還在送出中，等一下再引用'); return; }
        var txt = labelOf(m), zh = m.from === 'npc' && m.sub ? String(m.sub) : '';
        inst.setState({ replyTo: { text: part ? '「' + part + '」' : (zh || txt || '［訊息］'), who: m.from === 'me' ? '自己' : (ch && ch.name) || 'TA', sid: m.sid, sender: m.from === 'me' ? 'user' : 'npc', full: zh || txt, part: part || '' } });
        focusDraft();
      }

      // ================= 選取引用（局部引用） =================
      function sentences(t) {
        var out = [], re = /[^。！？!?…，、；,;\n]+[。！？!?…，、；,;]*[」』）)]*\s*|\n+/g, mm;
        while ((mm = re.exec(t))) { if (mm[0].trim()) out.push({ s: mm.index, e: mm.index + mm[0].length, t: mm[0] }); if (mm[0] === '') re.lastIndex++; }
        return out.length ? out : [{ s: 0, e: t.length, t: t }];
      }
      function part(c) {
        var t = String(c.txt || ''), ss = sentences(t), a = null, b = null;
        var el = X.openSheet('<div class="xm-peek"><b>選取要引用的部分</b><p>點句子選範圍（點頭尾可以縮短），或在下面直接用手指選字。</p></div>' +
          '<div class="xo-sens">' + ss.map(function (x, i) { return '<button type="button" class="xo-sen" data-xm="sen" data-i="' + i + '" aria-pressed="false">' + esc(x.t.trim()) + '</button>'; }).join('') + '</div>' +
          '<details class="xo-free"><summary>手動選字</summary><div class="xo-freet" tabindex="0">' + esc(t) + '</div></details>' +
          '<div class="xo-prev" aria-live="polite"><span>還沒選，會引用整則</span></div>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="cp">複製這段</button><button type="button" class="xm-btn" data-xm="mem">記住這段</button><button type="button" class="xm-btn p" data-xm="q">引用這段</button></div>', '選取引用', function (k, btn) {
            if (k === 'sen') {
              var i = +btn.getAttribute('data-i');
              if (a == null) { a = b = i; }
              else if (i < a) a = i; else if (i > b) b = i;
              else if (i === a && i === b) { a = b = null; }
              else if (i === a) a++; else if (i === b) b--;
              else { a = b = i; }
              try { var sl = window.getSelection(); if (sl) sl.removeAllRanges(); } catch (er) { /* 略過 */ }
              paint(); return;
            }
            var p = cur();
            if (k === 'cp') { X.closeSheet(); X.copyText(p || t); return; }
            if (k === 'q') { X.closeSheet(); quoteLocal(String(c.m.id), p && p !== t.trim() ? p : ''); return; }
            if (k === 'mem') { remember(c, p && p !== t.trim() ? p : ''); }
          });
        function manual() {
          try {
            var sl = window.getSelection(), box = el.querySelector('.xo-freet');
            if (!sl || sl.isCollapsed || !box || !box.contains(sl.anchorNode) || !box.contains(sl.focusNode)) return '';
            var x = String(sl.toString()).replace(/\s+/g, ' ').trim();
            return x && t.replace(/\s+/g, ' ').indexOf(x) >= 0 ? x : '';
          } catch (e) { return ''; }
        }
        function cur() { var m = manual(); if (m) return m; if (a == null) return ''; return t.slice(ss[a].s, ss[b].e).replace(/\s+/g, ' ').trim(); }
        function paint() {
          if (!el || !el.isConnected) return;
          el.querySelectorAll('.xo-sen').forEach(function (x) { var i = +x.getAttribute('data-i'); x.setAttribute('aria-pressed', String(a != null && i >= a && i <= b)); });
          var p = cur(); el.querySelector('.xo-prev').innerHTML = p ? '<b>引用：</b>「' + esc(p.slice(0, 140)) + (p.length > 140 ? '…' : '') + '」' : '<span>還沒選，會引用整則</span>';
        }
        var onSel = function () { if (!el.isConnected) { document.removeEventListener('selectionchange', onSel); return; } if (manual()) { a = b = null; } paint(); };
        document.addEventListener('selectionchange', onSel);
      }

      // ================= 多選 =================
      var multi = null, bar = null, mo = null, sizes = null;
      var pill = null, reachT = 0, reachId = '', activeSelection = true;
      function multiOn() { if (multi && (inst.state.view!=='chat' || inst.state.who!==multi.who || multi.turn!==X.roomTurn() || X.convOf(multi.who)?.id!==multi.room)) endMulti(); return !!multi; }
      function startMulti(c) {
        X.closeSheet();
        if (multi) endMulti();
        multi = { who:c.who, room:X.convOf(c.who)?.id, turn:X.roomTurn(), sel:new Set(), anchor:null };
        root.classList.add('xo-multi'); if (inst.__pics) inst.__pics.redraw();
        if (c.m) toggle(String(c.m.id));
        showBar(c.shot);
        if (window.MutationObserver) mo=new MutationObserver(rowsChanged);
        if (window.ResizeObserver) sizes=new ResizeObserver(reach);
        trackList();
        tut('multi_select');
      }
      function trackList() {
        const list=document.getElementById('msglist');
        if (!multi || !activeSelection || !list || list===multi.list) return;
        multi.list?.removeEventListener('scroll',reach);
        mo?.disconnect();
        sizes?.disconnect();
        multi.list=list;
        list.addEventListener('scroll',reach,{passive:true});
        mo?.observe(list,{childList:true,subtree:true});
        sizes?.observe(list);
        if (bar) sizes?.observe(bar);
        rowsChanged();
      }
      function pauseSelection() {
        if (multi?.list) {
          multi.list.removeEventListener('scroll',reach);
          multi.list=null;
          multi.index=null;
          multi.painted=null;
          multi.rows=null;
        }
        mo?.disconnect();
        sizes?.disconnect();
        stopReach();
      }
      function stopReach() {
        if (reachT) cancelAnimationFrame(reachT);
        reachT=0;
        reachId='';
        pill?.remove(); pill=null;
      }
      function endMulti() {
        pauseSelection();
        multi=null; mo=null; sizes=null;
        root.classList.remove('xo-multi');
        root.querySelectorAll('.xo-sel').forEach(x=>x.classList.remove('xo-sel'));
        bar?.remove(); bar=null;
        if (inst.__pics) inst.__pics.redraw();
      }
      function toggle(id) {
        if (!multi) return;
        id=String(id);
        const m=X.msgById(multi.who,id);
        if (!m || m.xk==='seal' || m.recalled) return;
        if (multi.sel.delete(id)) {
          multi.anchor=null;
          for (const remaining of multi.sel) multi.anchor=remaining;
        } else {
          multi.sel.add(id);
          multi.anchor=id;
        }
        changedSelection();
      }
      function canPick(x) { return (x.from === 'me' || x.from === 'npc') && !x.xk && !x.recalled; }
      function changedSelection() {
        multi.index=null;
        paintSel();
        paintBar();
        reach();
      }
      // The adapter replaces the thread on edits and pagination. Index it
      // once per snapshot, then count an offscreen range in constant time.
      function selectionIndex() {
        const list=X.thread(multi.who);
        if (multi.index?.list===list && multi.index.positions.size===list.length) return multi.index;
        const positions=new Map(), counts=new Uint32Array(list.length+1);
        for (let i=0;i<list.length;i++) {
          const item=list[i], id=String(item.id);
          positions.set(id,i);
          counts[i+1]=counts[i]+(canPick(item) && !multi.sel.has(id) ? 1 : 0);
        }
        return multi.index={list,positions,counts};
      }
      function selectRange(list,a,b) {
        const before=multi.sel.size;
        for (let i=Math.min(a,b),end=Math.max(a,b);i<=end;i++) {
          if (canPick(list[i])) multi.sel.add(String(list[i].id));
        }
        return multi.sel.size-before;
      }
      function pickTo(id) {
        if (!multiOn()) return false;
        const {list,positions}=selectionIndex();
        const a=positions.get(multi.anchor), b=positions.get(String(id));
        if (a==null || b==null) return false;
        const add=selectRange(list,a,b);
        if (!add) return false;
        multi.anchor=String(id);
        changedSelection();
        flash('多選了 '+add+' 則，一共 '+multi.sel.size+' 則');
        return true;
      }
      function rowsChanged() {
        if (!multi) return;
        multi.rows=null;
        multi.newRows=true;
        reach();
      }
      function reach() {
        if (!activeSelection || !multi || reachT) return;
        reachT=requestAnimationFrame(()=>{
          reachT=0;
          if (!multiOn() || !activeSelection) return;
          if (!multi.list?.isConnected) trackList();
          if (multi.newRows) {
            multi.newRows=false;
            if (bar && multi.painted!==X.thread(multi.who)) {
              const {list,positions}=selectionIndex();
              for (const id of multi.sel) {
                const row=list[positions.get(id)];
                if (!row || row.recalled || row.xk==='seal') multi.sel.delete(id);
              }
              if (!multi.sel.has(multi.anchor)) {
                multi.anchor=null;
                for (const id of multi.sel) multi.anchor=id;
              }
              paintBar();
            }
            paintSel();
          }
          paintReach();
        });
      }
      // A virtualized anchor may be only a spacer, or temporarily absent.
      // Derive the direction from the visible endpoints in message order.
      function paintReach() {
        if (!multi.anchor || !bar || !multi.list?.isConnected) return stopReach();
        const {list,positions,counts}=selectionIndex();
        const anchor=positions.get(multi.anchor);
        if (anchor==null) return stopReach();
        const box=multi.list.getBoundingClientRect(), foot=Math.min(box.bottom,bar.getBoundingClientRect().top);
        // A large jump can put both new spacers and old cells in the
        // viewport for one paint. Don't offer a range from just the old
        // cells. rowsChanged will run again when the spacers fill in.
        const rows=multi.rows || (multi.rows=multi.list.querySelectorAll(':scope > .cr-row'));
        let low=0, high=rows.length, first=Infinity, last=-1;
        while (low<high) {
          const mid=(low+high)>>>1;
          if (rows[mid].getBoundingClientRect().bottom<=box.top) low=mid+1;
          else high=mid;
        }
        for (let row=low;row<rows.length;row++) {
          const cell=rows[row], rect=cell.getBoundingClientRect();
          if (rect.top>=foot) break;
          if (cell.hasAttribute('data-window-mid')) return stopReach();
          for (const el of cell.querySelectorAll('[data-xmid]:not(.xp-meta)')) {
            const i=positions.get(el.getAttribute('data-xmid'));
            if (i==null || !canPick(list[i])) continue;
            const r=el.getBoundingClientRect(), k=Math.min(24,r.height);
            if (!k || r.bottom<box.top+k || r.top>foot-k) continue;
            first=Math.min(first,i); last=Math.max(last,i);
          }
        }
        if (last<0 || anchor>=first && anchor<=last) return stopReach();
        const up=anchor>last, dest=up?first:last;
        const n=counts[Math.max(anchor,dest)+1]-counts[Math.min(anchor,dest)];
        if (!n) return stopReach();
        reachId=String(list[dest].id);
        if (!pill) {
          pill=document.createElement('button');
          pill.type='button'; pill.className='xo-reach';
          pill.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path/></svg><span></span>';
          pill.addEventListener('click',e=>{ e.preventDefault(); e.stopPropagation(); if (reachId) pickTo(reachId); });
          root.appendChild(pill);
        }
        if (pill.dataset.range!==String(up?-n:n)) {
          pill.dataset.range=String(up?-n:n);
          pill.classList.toggle('up',up);
          pill.querySelector('path').setAttribute('d',up?'M12 19V5M6 11l6-6 6 6':'M12 5v14M6 13l6 6 6-6');
          pill.querySelector('span').textContent='選到這裡 · '+n+' 則';
          pill.setAttribute('aria-label','從最後點的那一則選到這裡，再多選 '+n+' 則');
        }
        const pr=(pill.offsetParent||root).getBoundingClientRect();
        const z=pr.width && pill.offsetParent ? pr.width/(pill.offsetParent.offsetWidth||pr.width) : 1;
        const top=Math.round((up?box.top+10-pr.top:foot-10-pr.top)/z-(up?0:pill.offsetHeight))+'px';
        if (pill.style.top!==top) pill.style.top=top;
      }
      function paintSel() {
        if (!multi) return;
        // Query the mounted nodes once, independent of the selection size.
        for (const cell of root.querySelectorAll('[data-xmid]:not(.xp-meta)')) {
          const on=multi.sel.has(cell.getAttribute('data-xmid'));
          if (cell.classList.contains('xo-sel')!==on) cell.classList.toggle('xo-sel',on);
        }
      }
      function upto(c) {
        startMulti({who:c.who});
        const {list,positions}=selectionIndex(), start=positions.get(String(c.m?.id));
        if (start==null) return;
        selectRange(list,start,list.length-1);
        multi.anchor=String(list[start].id);
        changedSelection();
        flash('選了 '+multi.sel.size+' 則，可以再點訊息調整；要連上面的一起選，按「↑ 往上」');
      }
      function extend(dir) {
        if (!multi) return;
        const {list,positions}=selectionIndex(), up=dir==='up';
        let edge;
        for (const id of multi.sel) {
          const pos=positions.get(id);
          if (pos!=null && (edge==null || (up ? pos<edge : pos>edge))) edge=pos;
        }
        if (edge==null) return;
        const add=selectRange(list,edge,up?0:list.length-1);
        if (add) {
          let i=up?0:list.length-1;
          while (!canPick(list[i])) i+=up?1:-1;
          multi.anchor=String(list[i].id);
          changedSelection();
        }
        flash(add ? (up?'往上':'往下')+'多選了 '+add+' 則，一共 '+multi.sel.size+' 則' : (up?'上面':'下面')+'的都已經選了');
      }
      function picked() {
        if (!multi) return [];
        return X.thread(multi.who).filter(m=>!m.recalled && m.xk!=='seal' && multi.sel.has(String(m.id)));
      }
      var BAR = [['q', '引用', 'quote'], ['fwd', '逐則轉發', 'fwd'], ['merge', '合併轉發', 'merge'], ['fav', '收藏', 'fav'], ['mem', '生成記憶', 'mem'], ['room', '移到頻道', 'cont'], ['shot', '截圖', 'shot'], ['del', '刪除', 'del']];   // 生成記憶（12/13）：chat-tidy.js 的 inst.__xzMemorize
      function showBar(shotFirst) {
        bar = document.createElement('div'); bar.className = 'xo-bar'; bar.setAttribute('role', 'toolbar'); bar.setAttribute('aria-label', '多選操作');
        var IC = Object.assign({ merge: 'M5 5h10v4H5zM5 11h10v4H5zM17 9l3 3-3 3M13 12h7M5 17h10v2H5z' }, X.IC);
        bar.innerHTML = '<div class="xo-bhd"><b>已選 <i>0</i> 則</b><span>' + (shotFirst ? '勾選要放進截圖的訊息' : '點訊息勾選或取消') + '</span><button type="button" data-xo="up" class="xo-ext" aria-label="從選到的最上面那一則，往上全部選起來">↑ 往上</button><button type="button" data-xo="down" class="xo-ext" aria-label="從選到的最下面那一則，往下全部選起來">↓ 往下</button><button type="button" data-xo="x" aria-label="結束多選">完成</button></div>' +
          '<div class="xo-bacts">' + BAR.map(function (b) { return '<button type="button" data-xo="' + b[0] + '" class="' + (b[0] === 'del' ? 'bad' : '') + (shotFirst && b[0] === 'shot' ? ' hl' : '') + '">' + X.ico(IC[b[2]]) + '<span>' + b[1] + '</span></button>'; }).join('') + '</div>';
        root.appendChild(bar);
        bar.addEventListener('click', function (e) { var b = e.target.closest('[data-xo]'); if (b && !b.disabled) barAct(b.getAttribute('data-xo')); });
        paintBar();
      }
      function paintBar() {
        if (!bar || !multi) return;
        multi.painted=X.thread(multi.who);
        var ms = picked(), n = ms.length, withSid = ms.filter(function (m) { return m.sid && /^m_/.test(String(m.sid)); }).length;
        bar.querySelector('.xo-bhd i').textContent = n;
        bar.querySelectorAll('[data-xo]').forEach(function (b) {
          var k = b.getAttribute('data-xo');
          if (k === 'x') return;
          b.disabled = !n || (k === 'q' && (withSid < 1 || withSid > 5)) || ((k === 'del' || k === 'mem' || k === 'room') && !withSid) || (k === 'mem' && typeof inst.__xzMemorize !== 'function') || (k === 'room' && !inst.__xch);
        });
        var qb = bar.querySelector('[data-xo="q"] span'); if (qb) qb.textContent = withSid > 5 ? '最多 5 則' : '引用';
      }
      function barAct(k) {
        if (!multiOn()) return;
        var who = multi && multi.who, ch = X.chOf(who), ms = picked(), nm = (ch && ch.name) || 'TA';
        if (k === 'x') { endMulti(); return; }
        if (!ms.length) return;
        if (k === 'up' || k === 'down') { extend(k); return; }
        var lines = ms.map(function (m) { return (m.from === 'me' ? '我' : nm) + '：' + (m.sub ? labelOf(m) + '（' + m.sub + '）' : labelOf(m)); });
        if (k === 'q') {
          var qs = ms.filter(function (m) { return m.sid && /^m_/.test(String(m.sid)); }).slice(0, 5);
          endMulti();
          if (qs.length === 1) { quoteLocal(String(qs[0].id)); return; }
          inst.setState({ replyTo: { who: qs.length + ' 則訊息', text: qs.map(function (m) { return (m.from === 'me' ? '你' : nm) + '：' + labelOf(m); }).join(' ／ ').slice(0, 160), sid: qs[0].sid, sids: qs.map(function (m) { return m.sid; }), sender: '', full: '' } });
          focusDraft(); return;
        }
        if (k === 'fav') {
          var F = window.WarmthFavorites, ok = 0;
          ms.forEach(function (m) { var t = labelOf(m); if (F && t && F.add({ messageId:m.sid, text: m.sub ? t + '\n（' + m.sub + '）' : t, from: m.from === 'me' ? 'me' : 'char', charId: ch && ch.id, charName: nm, at: m.ts })) ok++; if (m.sid && m.from !== 'me') api('/api/messages/' + encodeURIComponent(m.sid) + '/keep', { body: {} }).catch(function () {}); });
          endMulti(); flash(F ? '收藏了 ' + ok + ' 則' + (ok < ms.length ? '（' + (ms.length - ok) + ' 則重複或未儲存）' : '') : '收藏夾還沒載入，再試一次');
          if (ok) tut('message_favorited');
          return;
        }
        if (k === 'fwd' || k === 'merge') {
          // 一張最多 60 則、大約 3400 字；超過就照順序分成好幾張，一則都不丟
          var packs = [], room = 0, day = '';
          if (k === 'merge') ms.forEach(function (m) {
            var it = { s: m.from === 'me' ? 'me' : 'npc', n: m.from === 'me' ? '' : nm, t: m.sub ? labelOf(m) + '（' + m.sub + '）' : labelOf(m), at: m.ts }, len = Math.min(it.t.length, 512) + 32, d0 = new Date(m.ts).toDateString();
            if (d0 !== day) { len += 20; day = d0; }   // 換了一天會多一行日期
            if (!packs.length || packs[packs.length - 1].length >= 60 || room + len > 3400) { packs.push([]); room = 0; }
            packs[packs.length - 1].push(it); room += len;
          });
          pickTarget(k === 'merge' ? (packs.length > 1 ? '把 ' + ms.length + ' 則合成 ' + packs.length + ' 張聊天記錄（一張裝不下，照順序分開）' : '把 ' + ms.length + ' 則合成一張聊天記錄') : '逐則轉發 ' + ms.length + ' 則', function (cid, tn) {
            var send = function (body) { return api('/api/conversations/' + encodeURIComponent(cid) + '/messages', { body: body }); };
            // 合併轉發：對方聊天室收到一張「A 與 B 的聊天記錄」卡片（chat-more.js 畫），TA 讀得到每一句
            // 你的名字由後端照「我的資料」的暱稱補上（沒填就是「我」）
            // 分成好幾張時一張一張送（前面幾張 TA 先不回，最後一張到了才一起回）；中途失敗就停，照實說送到第幾張
            var sent = 0, total = packs.length;
            var job = k === 'merge'
              ? packs.reduce(function (p, items, i) { return p.then(function () { return send({ fwd: Object.assign({ b: nm, items: items }, total > 1 ? { part: [i + 1, total] } : {}) }); }).then(function () { sent++; if (total > 1 && sent < total) flash('正在轉發 ' + sent + '/' + total); }); }, Promise.resolve())
              : lines.reduce(function (p, l) { return p.then(function () { return send({ text: '［轉發自和' + nm + '的聊天］' + l }); }); }, Promise.resolve());
            job.then(function () { flash(k === 'merge' ? '已轉發給' + (tn || '對方') + '：' + (total > 1 ? total + ' 張' : '一張') + '聊天記錄' : '已轉發 ' + ms.length + ' 則'); }, function (e) { flash(total > 1 && sent ? '只送到第 ' + sent + ' 張（一共 ' + total + ' 張）：' + e.message : '轉發失敗：' + e.message); });
            endMulti();
          });
          return;
        }
        if (k === 'mem') { var mm = ms.filter(function (m) { return m.sid && /^m_/.test(String(m.sid)); }); endMulti(); inst.__xzMemorize(who, mm); return; }
        if (k === 'room') {   // 移到頻道（chat-channels.js）：只搬已經存好的，還沒送出去的留在原地
          var rm = ms.filter(function (m) { return m.sid && /^m_/.test(String(m.sid)); }).map(function (m) { return String(m.sid); });
          endMulti(); inst.__xch.move(who, rm.filter(function (id, i) { return rm.indexOf(id) === i; })); return;
        }
        if (k === 'shot') { var sel = ms.slice(); endMulti(); shot(sel, who); return; }
        if (k === 'del') {
          var ids = ms.filter(function (m) { return m.sid && /^m_/.test(String(m.sid)); }).map(function (m) { return m.sid; });
          X.confirmSheet('刪除 ' + ids.length + ' 則訊息？', '只從你的聊天畫面刪掉，刪了就找不回來；TA 之後也不會再看到這幾則。', '刪除', true, function () {
            endMulti();
            ids.reduce(function (p, id) { return p.then(function () { return api('/api/messages/' + encodeURIComponent(id), { method: 'DELETE' }); }); }, Promise.resolve())
              .then(function () { flash('已刪除 ' + ids.length + ' 則'); }, function (e) { flash('有幾則沒刪掉：' + e.message); });
          });
        }
      }
      // 多選中點訊息＝勾選（不引用、不播放）
      root.addEventListener('click', function (e) {
        if (!multiOn()) return;
        var t = e.target.closest && e.target.closest('[data-xmid]');
        if (t && root.contains(t) && !t.closest('.xm-sheet') && !t.closest('.xo-bar')) { e.stopPropagation(); e.preventDefault(); toggle(t.getAttribute('data-xmid')); }
      }, true);
      function pickTarget(title, then) {
        api('/api/conversations').then(function (convs) {
          var L = inst.__live, cur = X.convOf(inst.state.who), list = (Array.isArray(convs) ? convs : []).filter(function (c) { return (c.type === 'direct' || c.type === 'group') && (!cur || c.id !== cur.id); })
            .sort(function (a, b) { return (a.type === 'group') - (b.type === 'group'); });
          var nm = function (c) { if (c.type === 'group') return c.title || '群組'; var k = null; if (L && L.convOf) Object.keys(L.convOf).forEach(function (x) { if (L.convOf[x] && L.convOf[x].id === c.id) k = x; }); var cc = k ? X.chOf(k) : null; var bn = c.settings && c.settings.branchOf ? ' · ' + c.title : ''; return ((cc && cc.name) || c.title || '聊天') + (cc ? bn : ''); };
          X.openSheet('<div class="xm-peek"><b>' + esc(title) + '</b><p>轉發給誰？</p></div><div class="xm-results">' + (list.length ? list.map(function (c) { return '<button type="button" class="xm-hit" data-xm="to" data-id="' + esc(c.id) + '"><span><b>' + esc(nm(c)) + '</b><em>' + (c.type === 'group' ? '群組' : '私聊') + '</em></span></button>'; }).join('') : '<p class="xm-wait">沒有其他聊天可以轉發</p>') + '</div>', '轉發', function (k, b) {
            if (k !== 'to') return; X.closeSheet(); then(b.getAttribute('data-id'), (b.querySelector('b') || {}).textContent || '');
          });
        }, function (e) { flash('讀不到聊天列表：' + e.message); });
      }

      // ================= 訊息詳情 =================
      // Resolve the stored variant of this exact message, even if a different
      // one is now active. Never infer a charge from neighbouring timestamps.
      function rcOf(room, m, row) {
        if (!room || !row || row.gone || row.id!==m.sid || row.conversationId!==room ||
            !m.turn || row.turnId!==m.turn || row.variants?.mine!==row.variant) return null;
        try { return window.top.YWLen?.chargeFor?.(room,m.turn,row.variant); } catch { return null; }
      }
      function kindName(m) { return m.files ? '文件' : m.pic ? m.vid ? '影片' : '照片' : m.voice ? '語音' : m.type === 'stk' ? '表情' : m.type === 'rp' ? '紅包' : m.type === 'tf' ? '轉帳' : m.card ? '卡片' : '文字'; }
      function info(c) {
        var m = c.m, mine = m.from === 'me', nm = nameOf(mine ? 'user' : 'char', c.ch), txt = X.textOf(m);
        var rows = [['發送者', nm], ['時間', full(m.ts)], ['類型', kindName(m)], ['字數', Array.from(String(txt).replace(/\s+/g, '')).length + ' 字']];
        if (!mine) {
          rows.push(['模型', m.gen ? (m.gen.p === 'mock' ? '示範回覆（還沒接 AI）' : (m.gen.m || '服務預設模型') + (m.gen.p ? '・' + m.gen.p : '')) : '沒有紀錄（這項紀錄上線前的訊息）']);
          var room=X.convOf(c.who)?.id, unlinked='沒有可核對的本機紀錄，請查看錢包明細。';
          var costRow=rows.push(['虹幣', m.sid && m.turn ? '正在核對這一版的結算紀錄…' : unlinked])-1;
        } else rows.push(['虹幣', '自己傳的訊息不扣虹幣']);
        if (m.edited) rows.push(['編輯', m.orig ? '已編輯・原文：「' + m.orig + '」' : '已編輯']);
        if (m.q) rows.push(['引用', m.q.gone ? (m.q.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除') : (m.q.n > 1 ? m.q.n + ' 則訊息' : nameOf(m.q.sender, c.ch) + '：「' + (m.q.part || m.q.text) + '」') + (m.q.by === 'ai' ? '（TA 主動引用）' : '')]);
        if (m.reacts) { var rs = Object.keys(m.reacts).map(function (k) { return m.reacts[k]; }).filter(Boolean).join(' '); if (rs) rows.push(['表情回應', rs]); }
        rows.push(['記憶', m.memId ? '已加進長期記憶' : m.noMem ? '不納入記憶（整理記憶時跳過）' : '一般（照記憶設定整理）']);
        rows.push(['狀態', m.failed ? '沒送出' : !m.sid ? '傳送中' : mine ? '已送達' : '已收到']);
        if (m.sid) rows.push(['訊息編號', m.sid]);
        var el = X.openSheet('<div class="xm-peek"><b>訊息詳情</b><p>' + esc(String(labelOf(m) || '').slice(0, 120)) + '</p></div><dl class="xo-kv">' + rows.map(function (r) { return '<div><dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd></div>'; }).join('') + '<div class="xo-ver" hidden><dt>回覆版本</dt><dd></dd></div></dl>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">關閉</button>' + (m.sid ? '<button type="button" class="xm-btn" data-xm="cid">複製編號</button>' : '') + '</div>', '訊息詳情', function (k) { if (k === 'cid') X.copyText(m.sid); });
        if (m.sid && !mine) api('/api/messages/' + encodeURIComponent(m.sid)).then(function (r) {
          if (!el.isConnected) return;
          var fee=el.querySelectorAll('.xo-kv dd')[costRow], rc=rcOf(room,m,r);
          if (fee) fee.textContent=rc>0 ? '這個版本共 ' + rc + ' 虹幣（同一輪的氣泡合計）' : unlinked;
          if (!r || !r.variants) return;
          var v = el.querySelector('.xo-ver'); v.hidden = false; v.querySelector('dd').textContent = '第 ' + (r.variants.active + 1) + ' / ' + r.variants.count + ' 個版本（回覆下方的 ‹ › 可以左右翻）';
        }).catch(function () {
          var fee=el.isConnected && el.querySelectorAll('.xo-kv dd')[costRow];
          if (fee) fee.textContent=unlinked;
        });
      }

      // ================= 記憶標記、不納入記憶 =================
      function remember(c, p) {
        var m = c.m;
        if (m.memId) {
          X.confirmSheet('取消記住？', 'TA 的長期記憶會刪掉這一條（記憶館裡也看不到）。', '取消記住', true, function () {
            api('/api/memories/' + encodeURIComponent(m.memId), { method: 'DELETE' }).catch(function () {})
              .then(function () { return api('/api/messages/' + encodeURIComponent(c.sid) + '/flag', { body: { memId: null } }); })
              .then(function () { flash('已取消記住'); }, function (e) { flash(e.message); });
          });
          return;
        }
        X.closeSheet();
        api('/api/messages/' + encodeURIComponent(c.sid) + '/remember', { body: p ? { part: p } : {} }).then(function (r) {
          flash('已加進' + ((r && r.character) || 'TA') + '的長期記憶，記憶館裡看得到'); tut('memory_marked');
        }, function (e) { flash('沒記住：' + e.message); });
      }
      function nomem(c) {
        var on = !c.m.noMem;
        X.closeSheet();
        api('/api/messages/' + encodeURIComponent(c.sid) + '/flag', { body: { noMem: on } }).then(function () {
          flash(on ? '這則之後不會整理進記憶' : '這則恢復成一般訊息'); if (on) tut('memory_excluded');
        }, function (e) { flash(e.message); });
      }

      // ================= 繼續生成 =================
      function canCont(who, m) {
        if (!m || !m.turn || m.from !== 'npc') return false;
        var l = X.thread(who), i = l.indexOf(m);
        for (var k = i + 1; k < l.length; k++) if (l[k].from === 'me') return false;
        return true;
      }
      function cont(c) {
        X.closeSheet(); flash('TA 接著說…');
        api('/api/turns/' + encodeURIComponent(c.m.turn) + '/continue', { body: {} }).catch(function (e) { flash(e.message); });
      }

      // ================= 聊天截圖 =================
      var SHOT = { theme: 'room', time: true, names: true };
      try { Object.assign(SHOT, JSON.parse(localStorage.getItem('warmth.chat.shot') || '{}')); } catch (e) { /* 略過 */ }
      function solid(cs) {
        var bg = cs.backgroundColor;
        if (bg && !/rgba?\(0, 0, 0, 0\)|transparent/.test(bg)) return bg;
        var m = /(rgba?\([^)]+\)|#[0-9a-f]{3,8})/i.exec(cs.backgroundImage || '');
        return m ? m[1] : '';
      }
      function palette(theme) {
        if (theme === 'light') return { bg: '#F3F5F9', their: '#FFFFFF', theirInk: '#1F2533', mine: '#D6E6FF', mineInk: '#132544', sub: '#7A8499', q: 'rgba(31,37,51,.07)' };
        if (theme === 'dark') return { bg: '#0D1324', their: '#1D2640', theirInk: '#E8EDF6', mine: '#3A5AA8', mineInk: '#FFFFFF', sub: '#8E9BB8', q: 'rgba(255,255,255,.09)' };
        var p = palette('light');
        try {
          var a = root.querySelector('.cr-their .xp-bub'), b = root.querySelector('.cr-mine .xp-bub'), list = document.getElementById('msglist');
          if (a) { var ca = getComputedStyle(a); p.their = solid(ca) || p.their; p.theirInk = ca.color || p.theirInk; }
          if (b) { var cb = getComputedStyle(b); p.mine = solid(cb) || p.mine; p.mineInk = cb.color || p.mineInk; }
          var bgv = getComputedStyle(document.documentElement).getPropertyValue('--cr-bg').trim();
          p.bg = (list && solid(getComputedStyle(list))) || (/^#|^rgb/.test(bgv) ? bgv : '') || p.bg;
          var lum = function (c) { var m = /(\d+)\D+(\d+)\D+(\d+)/.exec(c) || [0, 240, 240, 240]; return (+m[1] * 0.3 + +m[2] * 0.59 + +m[3] * 0.11); };
          if (p.bg.charAt(0) === '#' || lum(p.bg) < 110) { p.sub = '#9AA7C4'; p.q = 'rgba(255,255,255,.12)'; }
        } catch (e) { /* 用淺色 */ }
        return p;
      }
      function wrap(ctx, text, maxW) {
        var out = [];
        String(text).split('\n').forEach(function (para) {
          var line = '';
          Array.from(para).forEach(function (ch) { var t = line + ch; if (ctx.measureText(t).width > maxW && line) { out.push(line); line = ch; } else line = t; });
          out.push(line);
        });
        return out;
      }
      function rr(ctx, x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
      function render(ms, who) {
        var ch = X.chOf(who), nm = (ch && ch.name) || 'TA', P = palette(SHOT.theme), S = 2, Wd = 375 * S, pad = 18 * S, av = 30 * S, maxW = 236 * S;
        var FONT = '-apple-system, "PingFang TC", "Noto Sans TC", "Microsoft JhengHei", sans-serif';
        var c = document.createElement('canvas'), ctx = c.getContext('2d');
        ctx.font = 15 * S + 'px ' + FONT;
        var items = ms.slice(0, 80).map(function (m) {
          var mine = m.from === 'me', t = labelOf(m) + (m.sub ? '\n' + m.sub : ''), q = m.q ? (m.q.gone ? (m.q.gone === 'recalled' ? '原訊息已撤回' : '原訊息已刪除') : (m.q.n > 1 ? m.q.n + ' 則訊息' : nameOf(m.q.sender, ch) + '：' + (m.q.part || m.q.text))) : '';
          ctx.font = 15 * S + 'px ' + FONT; var lines = wrap(ctx, t || ' ', maxW - 28 * S);
          ctx.font = 12 * S + 'px ' + FONT; var ql = q ? wrap(ctx, q, maxW - 40 * S).slice(0, 2) : [];
          ctx.font = 15 * S + 'px ' + FONT;
          var tw = 0; lines.forEach(function (l) { tw = Math.max(tw, ctx.measureText(l).width); });
          ctx.font = 12 * S + 'px ' + FONT; ql.forEach(function (l) { tw = Math.max(tw, ctx.measureText(l).width + 12 * S); });
          var bw = Math.min(maxW, tw + 28 * S), bh = lines.length * 22 * S + 18 * S + (ql.length ? ql.length * 17 * S + 12 * S : 0);
          var h = bh + (SHOT.names ? 18 * S : 0) + (SHOT.time ? 16 * S : 0) + 12 * S;
          return { m: m, mine: mine, lines: lines, ql: ql, bw: bw, bh: bh, h: h };
        });
        var head = 64 * S, foot = 40 * S, H = head + foot + items.reduce(function (a, b) { return a + b.h; }, 0);
        c.width = Wd; c.height = Math.min(H, 30000);
        ctx = c.getContext('2d'); ctx.textBaseline = 'top';
        ctx.fillStyle = P.bg; ctx.fillRect(0, 0, c.width, c.height);
        ctx.fillStyle = P.sub; ctx.textAlign = 'center';
        ctx.font = '700 ' + 15 * S + 'px ' + FONT; ctx.fillText('和 ' + nm + ' 的聊天', Wd / 2, 18 * S);
        var d0 = ms[0] && ms[0].ts, d1 = ms[ms.length - 1] && ms[ms.length - 1].ts, ds = function (t) { var d = new Date(t || Date.now()); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate(); };
        ctx.font = 11 * S + 'px ' + FONT; ctx.fillText(ds(d0) + (ds(d0) !== ds(d1) ? ' – ' + ds(d1) : ''), Wd / 2, 40 * S);
        var y = head;
        items.forEach(function (it) {
          var m = it.m, x0 = it.mine ? Wd - pad - av - 8 * S - it.bw : pad + av + 8 * S, yy = y;
          // 頭像：首字
          ctx.fillStyle = it.mine ? P.mine : P.their; ctx.beginPath(); ctx.arc(it.mine ? Wd - pad - av / 2 : pad + av / 2, yy + (SHOT.names ? 18 * S : 0) + av / 2, av / 2, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = it.mine ? P.mineInk : P.theirInk; ctx.textAlign = 'center'; ctx.font = '700 ' + 13 * S + 'px ' + FONT;
          ctx.fillText(Array.from(it.mine ? '我' : nm)[0], it.mine ? Wd - pad - av / 2 : pad + av / 2, yy + (SHOT.names ? 18 * S : 0) + av / 2 - 8 * S);
          if (SHOT.names) { ctx.textAlign = it.mine ? 'right' : 'left'; ctx.fillStyle = P.sub; ctx.font = 11 * S + 'px ' + FONT; ctx.fillText(it.mine ? '我' : nm, it.mine ? x0 + it.bw : x0, yy); yy += 18 * S; }
          ctx.fillStyle = it.mine ? P.mine : P.their; rr(ctx, x0, yy, it.bw, it.bh, 16 * S); ctx.fill();
          var ty = yy + 9 * S, ink = it.mine ? P.mineInk : P.theirInk;
          if (it.ql.length) {
            ctx.fillStyle = P.q; rr(ctx, x0 + 8 * S, ty, it.bw - 16 * S, it.ql.length * 17 * S + 8 * S, 9 * S); ctx.fill();
            ctx.fillStyle = ink; ctx.globalAlpha = 0.72; ctx.textAlign = 'left'; ctx.font = 12 * S + 'px ' + FONT;
            it.ql.forEach(function (l, i) { ctx.fillText(l, x0 + 14 * S, ty + 4 * S + i * 17 * S); });
            ctx.globalAlpha = 1; ty += it.ql.length * 17 * S + 12 * S;
          }
          ctx.fillStyle = ink; ctx.textAlign = 'left'; ctx.font = 15 * S + 'px ' + FONT;
          it.lines.forEach(function (l, i) { ctx.fillText(l, x0 + 14 * S, ty + i * 22 * S); });
          if (SHOT.time) { ctx.fillStyle = P.sub; ctx.font = 10 * S + 'px ' + FONT; ctx.textAlign = it.mine ? 'right' : 'left'; ctx.fillText(hm(m.ts), it.mine ? x0 + it.bw : x0, yy + it.bh + 3 * S); }
          y += it.h;
        });
        ctx.textAlign = 'center'; ctx.fillStyle = P.sub; ctx.globalAlpha = 0.7; ctx.font = '600 ' + 10 * S + 'px ' + FONT;
        ctx.fillText('WARMTH · 餘溫', Wd / 2, c.height - 26 * S); ctx.globalAlpha = 1;
        return c;
      }
      function shot(ms, who) {
        if (!ms.length) return;
        var el = null, url = '', blob = null;
        var paint = function () {
          var c = render(ms, who);
          url = c.toDataURL('image/png');
          c.toBlob(function (b) { blob = b; });
          if (!el || !el.isConnected) return;
          el.querySelector('.xo-shot img').src = url;
          el.querySelectorAll('[data-xm="th"]').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-v') === SHOT.theme)); });
          el.querySelectorAll('[data-xm="tg"]').forEach(function (b) { b.setAttribute('aria-pressed', String(!!SHOT[b.getAttribute('data-v')])); });
        };
        el = X.openSheet('<div class="xm-peek"><b>聊天截圖 · ' + ms.length + ' 則</b><p>可以換配色、顯示時間和名字；手機上長按圖片也能存。</p></div>' +
          '<div class="xm-chips"><button type="button" class="xm-chip" data-xm="th" data-v="room">跟聊天室</button><button type="button" class="xm-chip" data-xm="th" data-v="light">淺色</button><button type="button" class="xm-chip" data-xm="th" data-v="dark">夜色</button>' +
          '<button type="button" class="xm-chip" data-xm="tg" data-v="time">時間</button><button type="button" class="xm-chip" data-xm="tg" data-v="names">名字</button></div>' +
          '<div class="xo-shot"><img alt="聊天截圖預覽"></div>' +
          '<div class="xm-row"><button type="button" class="xm-btn" data-xm="close">關閉</button><button type="button" class="xm-btn" data-xm="share">分享</button><button type="button" class="xm-btn p" data-xm="dl">存成圖片</button></div>', '聊天截圖', function (k, b) {
            if (k === 'th') { SHOT.theme = b.getAttribute('data-v'); save(); paint(); }
            else if (k === 'tg') { var v = b.getAttribute('data-v'); SHOT[v] = !SHOT[v]; save(); paint(); }
            else if (k === 'dl') { var a = document.createElement('a'); a.href = url; a.download = 'warmth-chat-' + Date.now() + '.png'; document.body.appendChild(a); a.click(); a.remove(); flash('存好了（沒有反應的話，長按圖片儲存）'); tut('chat_screenshot'); }
            else if (k === 'share') {
              try {
                var f = blob && new File([blob], 'warmth-chat.png', { type: 'image/png' });
                if (f && navigator.canShare && navigator.canShare({ files: [f] })) { navigator.share({ files: [f], title: '餘溫聊天截圖' }).catch(function () {}); return; }
              } catch (e) { /* 改用下載 */ }
              flash('這個瀏覽器不能直接分享，先存成圖片再傳');
            }
          });
        function save() { try { localStorage.setItem('warmth.chat.shot', JSON.stringify(SHOT)); } catch (e) { /* 略過 */ } }
        paint();
      }

      // ================= 給長按選單（chat-menu.js）用 =================
      inst.__xops = {
        multiOn: multiOn, toggle: toggle, pickTo: pickTo, jump: jump, canCont: canCont,
        part: part, info: info, cont: cont, nomem: nomem,
        mem: function (c) { remember(c, ''); },
        multi: function (c) { startMulti(c); },
        upto: function (c) { upto(c); },
        shot: function (c) { startMulti({ who: c.who, m: c.m, shot: true }); }
      };

      // The quote navigator and chat scroll scripts are part of the
      // offline shell. Optional profile tools may not be cached at all.
      // Subscribe only during a cold handoff. A module may arrive after
      // the message query. Never poll or override newer user navigation.
      let sequence=0, pendingVisit;
      function waitForRoom(key,active,signal) {
        return new Promise(resolve=>{
          function finish() {
            clearTimeout(deadline);
            document.removeEventListener('wos:chat-commit',check);
            signal.removeEventListener('abort',finish);
            resolve();
          }
          function check() {
            if (!active() || W.chatScroll?.readyFor?.(key)) finish();
          }
          const deadline=setTimeout(finish,12000);
          document.addEventListener('wos:chat-commit',check);
          signal.addEventListener('abort',finish,{once:true});
          check();
        });
      }
      async function visitMessage(request) {
        pendingVisit?.abort();
        const controller=pendingVisit=new AbortController();
        const signal=controller.signal;
        const owner=W.draftOwner(),current=++sequence;
        const active=()=>!signal.aborted && current===sequence && W.draftOwner()===owner && !document.hidden;
        const leave=()=>controller.abort();
        const intent=['pointerdown','touchstart','wheel','keydown','input'];
        for (const type of intent) root.addEventListener(type,leave,{capture:true,passive:true});
        document.addEventListener('visibilitychange',leave);
        const stop=()=>{ if(active())flash(window.WarmthI18n?.t('find.expired')||'結果已變動，請重新搜尋。'); };
        // Text drafts belong to the room. In-progress edits, quotes, calls
        // and multi-selection do not survive a room change, so leave them in place.
        function editing(){
          const held=inst.state.call||inst.state.prof||inst.state.replyTo||multiOn()||X.sheet?.();
          if(held)flash(window.WarmthI18n?.t('find.editing')||'請先完成或關閉原本的編輯。');
          return !!held;
        }
        try {
          if(editing())return;
          if(!inst.__live?.keyOfConv) return stop();
          await inst.__live.reload();
          if(!active())return;
          const {id,mid,review}=await W.findIntent.resolve(request,signal);
          if(!active())return;
          if(editing())return;
          const key=inst.__live?.keyOfConv?.[id];
          if(!key || !inst.__openConv?.(id))return stop();
          const here=()=>active()&&inst.state.view==='chat' && inst.state.who===key && inst.__live?.convOf?.[key]?.id===id;
          // Wait for the actual view commit. A cold open can resolve data first,
          // then overwrite the explicit jump with the saved reading position.
          const ready=()=>here()&&W.chatScroll?.readyFor?.(key);
          if (!ready()) await waitForRoom(key,active,signal);
          if(!ready())return stop();
          await inst.__threadReady?.(key);
          if(!here())return;
          const source=full=>W.api('/api/core/find',{body:{op:'source',token:review,full},signal});
          const fresh=await source(false);
          if(!here()||editing())return;
          if(fresh.id!==id||fresh.mid!==mid)return stop();
          jump(mid,{who:key,here,original:()=>source(true)});
        } catch {stop();}
        finally {
          for (const type of intent) root.removeEventListener(type,leave,true);
          document.removeEventListener('visibilitychange',leave);
          if (pendingVisit===controller) pendingVisit=null;
        }
      }

      W.onVisibility?.(visible=>{
        activeSelection=visible;
        if(!visible){++sequence;pendingVisit?.abort();stopJump();pauseSelection();return;}
        if (multiOn()) trackList();
        const request=W.findIntent?.take();
        if(request)visitMessage(request);
      });

      // ================= 教學事件：送出、引用、編輯、表情 =================
      var origSend = inst.send;
      inst.send = function (override, cmd) {
        var r = inst.state.replyTo, had = typeof override === 'string' ? override : String(inst.state.draft || '').trim();
        var out = origSend.apply(this, arguments);
        if (!cmd && had && !out?.localCommand) { tut('message_sent'); if (r) tut('quoted_message_sent', { multi: !!(r.sids && r.sids.length > 1), part: !!r.part }); }
        return out;
      };
      if (typeof inst.stkSend === 'function') { var os = inst.stkSend; inst.stkSend = function () { var o = os.apply(this, arguments); tut('sticker_sent'); return o; }; }
      W.on && W.on(function (ev) {
        if (!ev || ev.type !== 'message_update' || !ev.message) return;
        var mt = ev.message.meta || {};
        if (ev.message.sender === 'user' && mt.edited && Date.now() - mt.edited < 5000) tut('message_edited');
      });
    }
  });
})();
