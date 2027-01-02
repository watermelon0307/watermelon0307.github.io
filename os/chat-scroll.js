/* 聊天自動捲動（WARMTH OS · 一對一聊天 #msglist、群聊 #gmsgs）
   - 你送出（文字、貼圖、照片、語音、紅包…）：不管現在捲到哪裡，都跳到最新一則（像 QQ）
   - 本來就停在最新：TA 的回覆、多則氣泡一則一則進來、正在輸入、圖片／貼圖／語音載入完、鍵盤或表情面板開合 → 一直停在最新
   - 正在往上看舊訊息：不硬把畫面拉走；右下角浮出「↓ N 則新訊息」，點一下回到最新（離最新很遠時顯示「回到最新」）
   - 打開聊天、換人：優先恢復上次閱讀的位置，沒有紀錄才停在最新一則
   12/8 內測：Main.dc.html 原本的 componentDidUpdate(prevProps, prevState) 等的是上一次的 state，
   但 dc-runtime 只傳 prevProps，所以「有新訊息就捲到底」從來沒執行過。原本的 toBottom() 改成交給這裡判斷。
   捲動一律直接設 scrollTop：平滑捲動在一些手機 WebView 會被鍵盤、版面變動或下一次重畫打斷而停在半路
   （群聊以前就是這樣：串流時每來一則就重畫，平滑捲動還沒捲完就被當成「沒在底部」，之後都不跟了）。
   除錯：localStorage「yw.debug.scroll」設成 1，主控台會印出捲動的判斷。 */
(function () {
  'use strict';
  if (window.YWChatStick) return;

  var EDGE = 1;   // 只容許 scrollHeight 和小數 scrollTop 的捨入差，不吞掉短距離滑動
  var reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)');

  function css() {
    if (document.getElementById('yw-cscroll-css')) return;
    var st = document.createElement('style');
    st.id = 'yw-cscroll-css';
    st.textContent =
      '.yw-newmsg{position:absolute;z-index:31;right:14px;bottom:120px;display:inline-flex;align-items:center;gap:6px;min-height:36px;padding:0 14px 0 11px;border:0;border-radius:18px;cursor:pointer;' +
      'font:700 12.5px/1 -apple-system,BlinkMacSystemFont,"PingFang TC","Noto Sans TC",sans-serif;color:#EAF1FF;background:rgba(14,20,46,.8);-webkit-backdrop-filter:blur(10px);backdrop-filter:blur(10px);' +
      'box-shadow:0 10px 24px -12px rgba(0,0,0,.7),inset 0 0 0 1px rgba(190,215,255,.24),inset 0 1px 0 rgba(255,255,255,.1);animation:ywNmIn .24s cubic-bezier(.22,1,.36,1)}' +
      '.yw-newmsg[hidden]{display:none}.yw-newmsg svg{width:15px;height:15px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}' +
      '.yw-newmsg.has{background:linear-gradient(135deg,rgba(255,143,190,.92),rgba(150,128,255,.92));color:#fff}' +
      '.yw-newmsg:active{transform:scale(.96)}.yw-newmsg:focus-visible{outline:2px solid #8FB8FF;outline-offset:2px}' +
      '@keyframes ywNmIn{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}' +
      '@media (prefers-reduced-motion:reduce){.yw-newmsg{animation:none}}';
    // 補舊訊息時不需要讓整頁氣泡一起重新播放 pop。
    st.textContent += '#msglist>.in[data-chat-age="older"]{animation:none}';
    // 先量出真實尺寸。很遠的列卸載氣泡、按鈕和媒體，留下等高且可搜尋的文字。
    st.textContent += '#msglist>.cr-row[data-window-mid]{height:var(--row-h);width:var(--row-w);flex:none;overflow:hidden}'+
      '#msglist>.cr-row[data-window-mid]>span{pointer-events:none;opacity:0;white-space:pre-wrap}';
    // WebKit can measure and window a row even without overflow-clip-margin.
    // Only enable the additional CSS containment where bubbles can overflow
    // safely. Partial support must not crop avatars, shadows or menus.
    st.textContent += '@supports (content-visibility:auto) and (contain-intrinsic-size:auto 1px auto 1px) and (overflow-clip-margin:48px){'+
      '#msglist[data-long-chat] > .cr-row[data-row-size]:not(.cr-typing){'+
      'flex-shrink:0;content-visibility:auto;contain-intrinsic-size:var(--row-w) var(--row-h);overflow-clip-margin:48px}}';
    // At the latest edge we already align to the new measured height.
    // A competing browser anchor can remember a now-clamped offset and
    // restore it during the next press when the last row expands again.
    st.textContent += '#msglist[data-chat-edge]{overflow-anchor:none}';
    document.head.appendChild(st);
  }

  // One observer per scroller. Reuse the real row measurements from makeStick,
  // and always keep the focused control, a selection or an active player mounted.
  const windows = new WeakMap(), rowRecords = new WeakMap(), rowObservers = new WeakMap();
  function watchRow(node, change) {
    const box = node?.parentElement;
    if (box?.id !== 'msglist' || !window.IntersectionObserver || !window.ResizeObserver ||
        !window.MutationObserver) return;
    // Rebinding an existing row means its identity or grouping changed.
    // Drop both the React placeholder and CSS intrinsic size. Ask for a
    // fresh measurement even if the new box has the same dimensions.
    if (node.hasAttribute('data-row-size')) {
      node.removeAttribute('data-row-size');
      change(false);
      const size = rowObservers.get(box);
      if (size) { size.unobserve(node); size.observe(node); }
    }
    let observer = windows.get(box);
    if (!observer) {
      const rows = new Set();
      const io = new IntersectionObserver(entries => {
        for (const entry of entries) {
          const rec = rowRecords.get(entry.target);
          if (!rec) continue;
          rec.outside = !entry.isIntersecting;
          rec.refresh();
        }
      }, { root:box, rootMargin:'1950px 0px' });
      let active = false;
      const toggle = () => {
        const enabled = box.hasAttribute('data-long-chat');
        if (active === enabled) return;
        active = enabled;
        if (active) for (const row of rows) io.observe(row);
        else {
          io.disconnect();
          for (const row of rows) rowRecords.get(row)?.refresh();
        }
      };
      const mo = new MutationObserver(toggle);
      mo.observe(box,{attributes:true,attributeFilter:['data-long-chat']});
      observer = { rows, io, mo, get active(){return active;} };
      windows.set(box,observer);
      toggle();
    }
    let collapsed = false;
    const rec = { outside:false, refresh() {
      const off = observer.active && rec.outside && !!node.dataset.rowSize;
      if (off === collapsed) return;
      if (off) {
        const selection = window.getSelection();
        if (node.contains(document.activeElement) || (!selection?.isCollapsed && selection?.containsNode(node,true)) ||
            node.querySelector('audio,video,.xp-playing,.xp-play,.xo-sel,[aria-busy=true]')) return;
      }
      collapsed = off;
      change(off);
    }};
    rowRecords.set(node,rec);
    observer.rows.add(node);
    if (observer.active) observer.io.observe(node);
    return () => {
      observer.io.unobserve(node);
      rowRecords.delete(node);
      observer.rows.delete(node);
      if (!observer.rows.size) {
        observer.io.disconnect();
        observer.mo.disconnect();
        windows.delete(box);
      }
    };
  }

  /**
   * 一個聊天捲動區的「停在最新」控制。
   * o.find()   → 現在的捲動區元素（重畫後可能換成新的，會自己重新接上）
   * o.host()   → 放「新訊息」按鈕的容器（要是 position: relative/absolute）
   * o.active() → 現在是不是在聊天畫面
   * 回傳：force() 跳到最新、follow() 停在最新就跟著、added(n) 來了 n 則別人的訊息、release() 別人要捲到某一則、state()
   */
  function makeStick(o) {
    // Install measured row sizes before the first offscreen row is replaced.
    // Short scrolls never show the jump button and still need these styles.
    css();
    var box = null, ro = null, mo = null, btn = null, btnTxt = null, btnLast = '', btnBottom = -1, btnHost = null;
    var stick = true, unseen = 0, touching = false, progUntil = 0, raf = 0, wantForce = false, lastH = 0;
    var alignSend = false;
    var name = o.name || '聊天捲動';

    // Remaining downward travel is non-negative. CSSOM rounds the two
    // heights independently, while scrollTop can remain fractional or
    // overshoot at the bottom during elastic scrolling. Preserve every
    // positive pixel so a short upward gesture still leaves follow mode.
    function gapOf(el) { return Math.max(0,el.scrollHeight - el.clientHeight - el.scrollTop); }
    function active() { try { return !!o.active(); } catch (e) { return false; } }
    function dbg(msg) { try { if (localStorage.getItem('yw.debug.scroll') === '1') console.log('[' + name + ']', msg); } catch (e) { /* 略過 */ } }
    function toEnd(el) { clearProbe(); progUntil = Date.now() + 120; el.scrollTop = el.scrollHeight; lastTop = el.scrollTop; }

    // ---------- 浮動按鈕：↓ N 則新訊息 ----------
    function ensureBtn() {
      var host = null;
      try { host = o.host(); } catch (e) { host = null; }
      if (!host) return null;
      if (btn && btnHost === host && btn.isConnected) return btn;
      if (!btn) {
        btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'yw-newmsg';
        btn.hidden = true;
        btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M6 13l6 6 6-6"/></svg><span></span>';
        btnTxt = btn.querySelector('span');
        btn.addEventListener('click', jump);
      }
      btnHost = host; btnBottom = -1;
      host.appendChild(btn);
      return btn;
    }
    function paint(scrolling, measuredGap) {
      var el = box, show = false;
      if (el?.id === 'msglist') el.toggleAttribute('data-chat-edge', stick && !touching);
      if (el && el.isConnected && active() && !stick) show = unseen > 0 || (measuredGap ?? gapOf(el)) > el.clientHeight * 0.8;
      var b = show ? ensureBtn() : btn;
      if (!b) return;
      if (show) {
        var t = unseen > 0 ? (unseen > 99 ? '99+' : unseen) + ' 則新訊息' : '回到最新';
        if (t !== btnLast) { btnLast = t; btnTxt.textContent = t; b.setAttribute('aria-label', unseen > 0 ? '有 ' + unseen + ' 則新訊息，回到最新' : '回到最新的訊息'); }
        b.classList.toggle('has', unseen > 0);
        if (scrolling && !b.hidden && btnBottom !== -1) return;
        // 放在訊息區的右下角（輸入列、表情面板、鍵盤高度不同時跟著動）；畫面有縮放時換回設計稿的 px
        try {
          var hr = btnHost.getBoundingClientRect(), br = el.getBoundingClientRect(), k = (hr.height / btnHost.offsetHeight) || 1;
          var bt = Math.max(8, Math.round((hr.bottom - br.bottom) / k + 12));
          if (bt !== btnBottom) { btnBottom = bt; b.style.bottom = bt + 'px'; }
        } catch (e) { /* 略過 */ }
      }
      if (b.hidden === show) b.hidden = !show;
    }
    // Only the jump button owns this animation. Leave ordinary scrolling,
    // kinetic scrolling and text selection to the browser. A queued resize,
    // scroll event or reply must not finish a trip the reader interrupted.
    var trip = null;
    function stopTrip(input) {
      if (!trip) return;
      const waiting = trip.waiting;
      cancelAnimationFrame(trip.frame);
      trip = null;
      if (input && box) {
        lastTop = box.scrollTop;
        stick = gapOf(box) <= EDGE;
        if (!stick) unseen += waiting;
        soon(false);
      }
    }
    function jump() {
      o.onLatest?.();
      var el = cur(); if (!el) return;
      stopTrip();
      clearProbe();
      alignSend = wantForce = false;
      // Keep the badge count in flight. A tap or wheel interrupt is not
      // evidence that the reader reached the latest message.
      var waiting = unseen;
      stick = true; unseen = 0;
      var from = el.scrollTop, motion = window.WarmthMotion;
      var duration = reduced?.matches ? 0 : (motion?.ms?.(260) ?? 260);
      paint();
      if (!duration || gapOf(el) <= EDGE) { toEnd(el); return; }
      var start = performance.now();
      var job = trip = {frame: requestAnimationFrame(move), waiting};
      function move(now) {
        if (trip !== job) return;
        if (el !== box || !el.isConnected || !active() || document.hidden) { stopTrip(); return; }
        var t = Math.max(0, (now-start)/duration);
        if (t >= 1 || reduced?.matches || motion?.still?.()) {
          trip = null;
          toEnd(el);
          o.onScroll?.(true);
          return;
        }
        var progress = motion?.curve?.(t, 0, true) ?? (1-Math.pow(1-t,3));
        el.scrollTop = from + (el.scrollHeight-el.clientHeight-from)*progress;
        job.frame = requestAnimationFrame(move);
      }
    }

    // ---------- 內容或大小變了：停在最新的話就跟著 ----------
    function forceEnd(el) {
      alignSend = wantForce = false;
      stick = true; unseen = 0;
      toEnd(el); dbg('跳到最新');
    }
    function check() {
      raf = 0;
      if (trip) return;
      var el = cur();
      if (!el || !active()) { paint(); return; }
      var h = el.clientHeight;
      if (wantForce) forceEnd(el);
      else if (stick && !touching) followEnd(el, true);
      else if (!stick && lastH && h !== lastH) {
        // 正在看舊訊息時鍵盤／面板開合：保持畫面最下面那一行不動
        progUntil = Date.now() + 120;
        el.scrollTop += lastH - h;
        lastTop = el.scrollTop;
      }
      lastH = h;
      paint();
    }
    function soon(force) {
      if (force) { stopTrip(); wantForce = true; }
      if (!raf) raf = requestAnimationFrame(check);
    }

    // 玩家自己往上捲（手指、滑鼠滾輪、捲軸、鍵盤，而且 scrollTop 變小）才算在看舊訊息。
    // 內容變多、整段重畫時瀏覽器的捲動錨點會自己微調 scrollTop、發出捲動事件，那些不能當成玩家滑走
    // （群聊每次重畫都整段換掉，錨點會往上調幾十 px；以前因此不再跟著最新）
    var lastTop = 0, lastInput = 0, contact = false;
    function readingUp(top) {
      var now = Date.now();
      return top < lastTop && now >= progUntil && (touching || now - lastInput < 900);
    }
    // Some compositors deliver the new scrollTop (or even the scroll
    // event) before the passive wheel listener. Only hold a move away
    // from an unchanged bottom edge. New content and keyboard resizes
    // still follow immediately, and a layout shift alone never detaches.
    var probe = 0, waiting = 0, due = false;
    function clearProbe() {
      if (probe) clearTimeout(probe);
      probe = waiting = 0;
      due = false;
    }
    function leaveLatest() {
      stick = false;
      unseen += waiting;
      clearProbe();
    }
    function holdUp(top, gap) {
      if (probe) return true;
      if (touching || top >= lastTop || Math.abs(top + gap - lastTop) > EDGE) return false;
      lastTop = top;
      probe = setTimeout(function () {
        // A timer can fire before the passive wheel event on a busy
        // thread. Remember the displacement and incoming count until
        // the frame which would actually move the list.
        due = true;
        if (stick) soon(false);
      }, 110);
      return true;
    }
    function followEnd(el, frame) {
      if (trip) return;
      var gap = gapOf(el);
      if (gap <= EDGE) { clearProbe(); return; }
      // A compositor scroll can be visible before the scroll event. Never
      // undo it from a queued resize check or from the alignment timer.
      if (readingUp(el.scrollTop)) leaveLatest();
      else if ((frame && due) || !holdUp(el.scrollTop, gap)) toEnd(el);
    }
    function onScroll(event) {
      // A removed room may still deliver its last compositor event.
      // Its empty dimensions must not restore follow mode in a new room.
      var el = box;
      if (!el?.isConnected || event.currentTarget!==el) return;
      if (trip) return;
      var g = gapOf(el), top = el.scrollTop;
      if (g <= EDGE) { clearProbe(); if (!stick || unseen) dbg('回到最新'); stick = true; unseen = 0; }
      else if (stick && readingUp(top)) { dbg('往上看舊訊息（離最新 ' + Math.round(g) + 'px）'); leaveLatest(); }
      else if (stick && !touching && !holdUp(top, g)) soon(false);
      lastTop = top;
      // Pagination must see the new state on this very scroll. A capture
      // listener on document would see the previous state on a one-step return.
      o.onScroll?.(stick);
      paint(true, g);
    }
    function onDown(e) {
      if (e.type === 'touchstart') contact = true;
      touching = true;
      // Restore native anchoring immediately for selection and panning.
      if (box?.id === 'msglist') box.removeAttribute('data-chat-edge');
      onInput();
    }
    function onUp(e) {
      if (!touching) return;
      // Native panning cancels the pointer *at the start* of a swipe.
      // When Touch Events are available, only the final touch ends it.
      if (contact && (e.type.startsWith('pointer') || e.touches?.length)) return;
      contact = touching = false;
      lastInput = Date.now();
      if (stick) soon(false);
    }
    function onInput(event) {
      if (event && (event.ctrlKey || event.metaKey || event.shiftKey ||
          !event.deltaY || Math.abs(event.deltaX) > Math.abs(event.deltaY))) return;
      lastInput = Date.now(); progUntil=0; stopTrip(true);
      if (!event || event.deltaY >= 0 || !stick || !box) return;
      alignSend = wantForce = false;
      if (!probe) return;
      var gap = gapOf(box);
      if (gap > EDGE) {
        leaveLatest();
        o.onScroll?.(false);
        paint(false, gap);
      } else clearProbe();
    }
    function onLoad(e) { var t = e && e.target; if (t && /^(IMG|VIDEO|IFRAME)$/.test(t.tagName)) soon(false); }
    const canWindow = !!window.IntersectionObserver && !!window.MutationObserver;
    // At fractional zoom the intrinsic size can come back a layout unit
    // smaller on every pass (e.g. 1/64 CSS px). Always compare to the last
    // accepted measurement, independently on each axis, so errors cannot add up.
    const rowTolerance = 1 / 16;
    function measureRows(entries) {
      if (!canWindow || box?.id !== 'msglist') return;
      for (const {target,contentRect} of entries) {
        if (target.parentElement !== box || !target.classList.contains('cr-row')) continue;
        // An unmounted row only reflects the cached size, not the message.
        if (target.hasAttribute('data-window-mid')) continue;
        let {width,height} = contentRect;
        if (!(width > 0 && height > 0)) continue;
        const previous = target.dataset.rowSize;
        if (previous) {
          const [w,h] = previous.split(':').map(Number);
          if (Math.abs(width-w) < rowTolerance) width = w;
          if (Math.abs(height-h) < rowTolerance) height = h;
          if (width === w && height === h) continue;
          // Keep the bottom edge anchored. Compensate only the newly wrapped
          // line of the latest response, never resize the scroll container.
          if (stick && !touching && active() && target===box.lastElementChild &&
              target.classList.contains('cr-their') && height>h+2 && height-h<65 && h>20) {
            const motion=window.WarmthMotion;
            if (motion?.grow) motion.grow(target,h,height);
            // A preceding shell can still own this newly opened chat.
            else motion?.animate(target,[{scale:'1 '+h/height,transformOrigin:'bottom'},
              {scale:'1 1',transformOrigin:'bottom'}],145,{easing:'ease-out'});
          }
        }
        target.style.setProperty('--row-w', width + 'px');
        target.style.setProperty('--row-h', height + 'px');
        target.dataset.rowSize = width + ':' + height;
        rowRecords.get(target)?.refresh();
      }
    }
    let watched = new WeakSet();
    function observeKids(el) {
      const direct = el.id === 'msglist';
      if (!ro && !direct) return;
      // The initial page has up to 60 messages. Apply the same measured
      // window there and when returning to the latest page after pagination.
      let left = el.childElementCount;
      if (ro && canWindow && direct) el.toggleAttribute('data-long-chat', left >= 45);
      for (let c = el.firstElementChild; c; c = c.nextElementSibling, left--) {
        // Positional selectors invalidate every chat row on append. Only
        // change the nodes that cross the 4- and 5-element animation limits.
        if (direct) {
          const age = left>5 ? 'older' : left===5 ? 'fifth' : null;
          if (c.getAttribute('data-chat-age')!==age) {
            if (age) c.setAttribute('data-chat-age',age);
            else c.removeAttribute('data-chat-age');
          }
        }
        if (ro && !watched.has(c)) { watched.add(c); ro.observe(c); }
      }
    }
    function unbind() {
      if (!box) return;
      stopTrip();
      clearProbe();
      if (box.id === 'msglist') box.removeAttribute('data-chat-edge');
      box.removeEventListener('scroll', onScroll);
      box.removeEventListener('pointerdown', onDown); box.removeEventListener('touchstart', onDown); box.removeEventListener('wheel', onInput);
      box.removeEventListener('load', onLoad, true);
      if (ro) ro.disconnect();
      rowObservers.delete(box);
      watched = new WeakSet();
      if (mo) mo.disconnect();
      ro = mo = null; box = null;
      contact = touching = false; lastInput = 0;
    }
    function cur() {
      var el = null;
      try { el = o.find(); } catch (e) { el = null; }
      if (el === box) return el;
      unbind();
      if (!el) return null;
      box = el; lastH = el.clientHeight; lastTop = el.scrollTop;
      el.addEventListener('scroll', onScroll, { passive: true });
      el.addEventListener('pointerdown', onDown, { passive: true });
      el.addEventListener('touchstart', onDown, { passive: true });
      el.addEventListener('wheel', onInput, { passive: true });
      el.addEventListener('load', onLoad, true);   // 圖片、貼圖、影片載入完（load 不會冒泡，用捕捉）
      if (window.ResizeObserver) {
        ro = new ResizeObserver(function (entries) {
          if (box !== el) return;
          // ResizeObserver runs after animation frames. Waiting for the next
          // one can expose a gap for a whole paint as the initial bubbles
          // acquire their final heights. Settle the latest edge *before*
          // writing any measured row styles. Never take over a press,
          // manual scroll, deliberate jump, or a parked conversation.
          if (el.id === 'msglist' && stick && !touching && !wantForce && active() &&
              el.isConnected && !document.hidden && !document.documentElement.matches('.wos-parked,.wos-covered'))
            followEnd(el);
          measureRows(entries);
          soon(false);
        });
        if (el.id === 'msglist') rowObservers.set(el,ro);
        ro.observe(el);   // 捲動區本身變矮／變高：鍵盤、表情面板、引用列
      }
      observeKids(el);  // 每一則訊息變高：照片撐開、文字變語音、卡片載好
      if (window.MutationObserver) {
        mo = new MutationObserver(function (recs) {
          let rowsChanged = false, inserted = false;
          if (ro || box?.id==='msglist') for (const r of recs) {
            if (r.target !== box || r.type !== 'childList') continue;
            rowsChanged = true;
            if (r.addedNodes.length) inserted = true;
            if (ro) for (const node of r.removedNodes) if (watched.delete(node)) ro.unobserve(node);
          }
          if (box && rowsChanged) {
            observeKids(box);
            // 只有本人送出且新列已進入 DOM 才立即對齊。等下一幀再捲會晚一幀看到第一則訊息。
            // 若渲染器沿用舊列，仍會走 check()。補頁、引用與收到回覆都沿用原來的閱讀位置。
            if (inserted && alignSend && wantForce && box.id === 'msglist' && active()) forceEnd(box);
          }
          soon(false);
        });
        // Direct message rows are individually observed for size changes.
        // A new token inside an existing line does not need a scrollHeight read.
        const measured = !!ro && el.id === 'msglist';
        mo.observe(el, { childList: true, subtree: !measured, characterData: !measured });
      }
      return el;
    }
    // 手指放開不一定發生在捲動區上（滑出去才放開）：放開事件聽整頁
    ['pointerup', 'pointercancel', 'touchend', 'touchcancel'].forEach(function (t) { document.addEventListener(t, onUp, true); });
    document.addEventListener('keydown', function (e) { if (/^(PageUp|PageDown|ArrowUp|ArrowDown|Home|End| )$/.test(e.key) && !/^(INPUT|TEXTAREA)$/.test((e.target && e.target.tagName) || '')) onInput(); }, true);

    // 保險：有些變化（字型載完、CSS 動畫改高度、整個畫面重畫換了捲動區）不會觸發上面任何一個，每 0.5 秒對齊一次
    function alignVisible() {
      if (trip) return;
      var el = cur();
      if (el && active() && stick && !touching) followEnd(el);
      paint();
    }
    var alignTimer = 0;
    function watchAlignment() {
      if (document.hidden || document.documentElement.matches('.wos-parked,.wos-covered')) {
        stopTrip();
        clearProbe();
        clearInterval(alignTimer);
        alignTimer = 0;
      } else if (!alignTimer) {
        alignTimer = setInterval(alignVisible, 500);
        soon(false);
      }
    }
    ['wos:shown','wos:hidden','wos:covered','wos:uncovered','visibilitychange'].forEach(function (event) {
      document.addEventListener(event, watchAlignment);
    });
    watchAlignment();

    return {
      force: function () { alignSend = false; soon(true); },
      sent: function () { alignSend = true; soon(true); },
      follow: function () { soon(false); },
      added: function (n) { n = Math.max(0, n | 0); if (trip) trip.waiting += n; else if (probe) waiting += n; else if (!stick && n) { unseen += n; dbg('看舊訊息中，新訊息 ' + unseen); } soon(false); },
      release: function () { stopTrip(); clearProbe(); alignSend = wantForce = false; stick = false; paint(); },
      atLatest: function () { return stick; },
      state: function () { var el = cur(); return { stick: stick, unseen: unseen, gap: el ? Math.round(gapOf(el)) : null }; }
    };
  }
  window.YWChatStick = makeStick;

  // ============================================================
  // 一對一聊天（Main.dc.html，dc-runtime）
  // ============================================================
  // Only stable server ids and a row offset survive switching rooms. Each
  // conversation and alternate timeline has its own key in the scoped session.
  function trackReading(inst, stick, root) {
    const storageKey='warmth.local.chat.positions.v1', limit=24;
    const saved=new Map();
    let pending=null, button=null, timer=0, dirty=false, revision=0;
    try {
      const rows=JSON.parse(sessionStorage.getItem(storageKey)||'[]');
      if (Array.isArray(rows)) for (const entry of rows.slice(-limit)) {
        if (typeof entry?.id==='string' && typeof entry.sid==='string' &&
            Number.isFinite(entry.offset) && Number.isSafeInteger(entry.depth) && entry.depth>0)
          saved.set(entry.id,entry);
      }
    } catch { /* session storage unavailable */ }
    const room=key=>inst.__live?.convOf?.[key]?.id;
    const current=()=>inst.state.view==='chat' && room(inst.state.who);
    const box=()=>document.getElementById('msglist');
    const scale=(el,r)=>(el.offsetHeight && r.height/el.offsetHeight)||1;
    function save() {
      if (!dirty || W.isCurrentProfile?.()===false) return;
      try {
        if (saved.size) sessionStorage.setItem(storageKey,JSON.stringify(Array.from(saved.values())));
        else sessionStorage.removeItem(storageKey);
        dirty=false;
      } catch { /* Retain the bounded map in memory. */ }
    }
    function forget(id) {
      if (saved.delete(id)) { dirty=true; save(); }
    }
    function capture() {
      clearTimeout(timer);
      const id=current(),el=box();
      if (!id || button || pending || !el) return;
      // The latest edge has no reading bookmark. The common scrollend
      // path can skip a synchronous layout while new bubbles are arriving.
      if (stick.atLatest() && !saved.has(id)) return;
      if (!el.clientHeight || W.isCurrentProfile?.()===false) return;
      if (stick.atLatest()) { forget(id); return; }
      const bounds=el.getBoundingClientRect();
      const list=inst.state.threads[inst.state.who] || [];
      for (const cell of el.querySelectorAll('[data-xmid]')) {
        const row=cell.closest('.cr-row')||cell;
        const rect=row.getBoundingClientRect();
        if (!rect.height || rect.bottom<=bounds.top+2 || rect.top>=bounds.bottom) continue;
        const i=list.findIndex(m=>String(m.id)===cell.dataset.xmid);
        const sid=list[i]?.sid;
        if (!sid) continue;
        const depth=list.length-i, offset=(rect.top-bounds.top)/scale(el,bounds);
        const prior=saved.get(id);
        if (prior?.sid===sid && prior.depth===depth && Math.abs(prior.offset-offset)<.5) return;
        saved.delete(id);
        saved.set(id,{id,sid,depth,offset});
        if (saved.size>limit) saved.delete(saved.keys().next().value);
        dirty=true;
        save();
        return;
      }
    }
    function cancel() {
      revision++;
      clearTimeout(timer);
      pending=null;
      button?.remove();
      button=null;
    }
    function latest() { cancel(); forget(current()); }
    function release() {
      cancel();
      const stamp=revision;
      stick.release();
      return () => stamp===revision;
    }
    function offer(entry) {
      if (current()!==entry.id || !inst.__xops?.jump || W.isCurrentProfile?.()===false) return;
      button=document.createElement('button');
      button.type='button';
      button.className='yw-newmsg yw-read-again';
      button.textContent='回到上次閱讀';
      button.style.bottom='168px';
      button.onclick=()=>{
        cancel();
        if (current()===entry.id) inst.__xops.jump(entry.sid);
      };
      root.appendChild(button);
    }
    async function restore(entry,key) {
      const active=()=>entry===pending && current()===entry.id && inst.state.who===key;
      const frame=()=>new Promise(ok=>requestAnimationFrame(ok));
      try {
        // Wait for the normal first page, never start a competing fetch.
        await inst.__threadReady?.(key);
        if (!active()) return;
        await frame();
        const message=()=>inst.state.threads[key]?.find(m=>m.sid===entry.sid);
        if (!active()) return;
        if (!message()) {
          const found=await inst.__loadUntil?.(key,entry.sid,3,active);
          if (!active()) return;
          if (!found) throw Error('position unavailable');
        }
        // A collapsed row is measured already. Moving to it causes the
        // IntersectionObserver to mount the actual bubble. Correct once more.
        let aligned=0;
        for (let i=0;i<12 && active();i++) {
          await frame();
          if (!active()) return;
          const el=box(),m=message();
          if (!m || !el?.clientHeight) continue;
          const id=CSS.escape(String(m.id));
          const cell=el.querySelector('[data-xmid="'+id+'"],[data-window-mid="'+id+'"]');
          if (!cell) continue;
          const bounds=el.getBoundingClientRect(),row=cell.closest('.cr-row')||cell;
          const r=row.getBoundingClientRect();
          if (!r.height) continue;
          const delta=(r.top-bounds.top)/scale(el,bounds)-entry.offset;
          stick.release();
          if (Math.abs(delta)>.75) { el.scrollTop+=delta; aligned=0; }
          else if (!row.hasAttribute('data-window-mid') && ++aligned===2) {
            pending=null;
            stick.follow();
            return;
          }
        }
      } catch { /* A missing/deleted anchor must never block the room. */ }
      if (active()) {
        pending=null;
        stick.force();
        offer(entry);
      }
    }
    function enter(key) {
      cancel();
      if (W.isCurrentProfile?.()===false) return;
      const entry=saved.get(room(key));
      if (!entry) { stick.force(); return; }
      // Do not auto-load an unbounded history on a deep return.
      if (entry.depth>300) { stick.force(); offer(entry); return; }
      // The same saved position may be reopened before an earlier page
      // fetch resolves. Every attempt needs a distinct cancellation token.
      pending={...entry};
      stick.release();
      restore(pending,key);
    }
    function intent(e) {
      if (!current()) return;
      if (e.type==='keydown' && !/^(ArrowUp|ArrowDown|PageUp|PageDown|Home|End| )$/.test(e.key)) return;
      if (e.type==='keydown' && e.target?.matches?.('textarea,input,[contenteditable]')) return;
      if (e.target?.closest?.('.yw-read-again')) return;
      if (e.type==='pointerdown' && !box()?.contains(e.target)) {
        if (!stick.atLatest()) capture();
        return;
      }
      cancel();
    }
    for (const name of ['pointerdown','wheel','keydown']) root.addEventListener(name,intent,{passive:true,capture:true});
    root.addEventListener('scroll',e=>{
      if (e.target?.id!=='msglist' || pending || !current()) return;
      clearTimeout(timer);
      timer=setTimeout(capture,160);
    },true);
    root.addEventListener('scrollend',e=>{ if (e.target?.id==='msglist') capture(); },true);
    document.addEventListener('wos:hidden',capture);
    window.addEventListener('pagehide',capture);
    return {capture,enter,cancel,latest,release,active:()=>!!pending};
  }


  var W = window.WOS;
  if (!W) return;
  W.adapt('Main', function (inst) {
    if (!inst || inst.__cscroll) return;
    var root = W.root();
    if (!root) return;
    inst.__cscroll = true;
    inst.__watchChatRow = watchRow;
    // Input-to-next-frame (includes event queuing). Never record input contents.
    root.addEventListener('input', ev=>{
      if (ev.target?.id !== 'draft' || document.hidden) return;
      requestAnimationFrame(()=>{
        try { window.top.WarmthFluid?.note('input',performance.now()-ev.timeStamp); } catch {}
      });
    },true);
    function inChat() { var s = inst.state || {}; return s.view === 'chat'; }
    var S = makeStick({ name: '聊天捲動', find: function () { return document.getElementById('msglist'); }, host: function () { return W.root(); }, active: inChat,
      onLatest: latest, onScroll: paginate });
    const reading=trackReading(inst,S,root);

    // A requestAnimationFrame after the scroll alignment measures pre-paint
    // visibility. Only send a duration to diagnostics, never a row or a draft.
    let visible=true, visit=0, sentVisit=-1;
    let stopFlight=null;
    W.onVisibility?.(on=>{ visible=on; if (!on) {visit++;stopFlight?.();} });
    // The list clips everything below the last row. Move an inert text-only
    // surface over the composer, then hand off to the real, accessible row.
    // Never copy a media element, form control, quote, message ID or listener.
    function flyFromInput(el,bubble,source,r,motion) {
      stopFlight?.();
      const text=bubble.querySelector(':scope > .sc-interp')?.textContent;
      if (!text || r.height>155 || bubble.querySelector('.xq,img,[role=img]') || window.WarmthFluid?.policy.light) {
        motion.animate(bubble,[{opacity:.55,translate:'0 8px'},{opacity:1,translate:'0 0'}],'page');
        return;
      }
      const scale=scaleOf(el);
      const style=getComputedStyle(bubble), flight=document.createElement('span');
      flight.className='wm-flight';
      flight.setAttribute('aria-hidden','true');
      flight.inert=true;
      flight.textContent=text;
      Object.assign(flight.style,{
        position:'fixed',left:r.left+'px',top:r.top+'px',pointerEvents:'none',overflow:'hidden',
        width:r.width/scale+'px',height:r.height/scale+'px',transform:'scale('+scale+')',transformOrigin:'top left',
        zIndex:999,boxSizing:'border-box',overflowWrap:'anywhere',whiteSpace:style.whiteSpace,
        fontFamily:style.fontFamily,fontSize:style.fontSize,fontWeight:style.fontWeight,
        letterSpacing:style.letterSpacing,lineHeight:style.lineHeight,padding:style.padding,
        border:style.border,borderRadius:style.borderRadius,color:style.color,background:style.background
      });
      const dx=source.left-r.left+(6-parseFloat(style.paddingLeft))*scale;
      const dy=source.top-r.top;
      document.body.append(flight);
      const travel=motion.animate(flight,[
        {translate:dx+'px '+dy+'px',borderRadius:'22px',opacity:.65},
        {translate:'0 0',opacity:1,offset:.85},{translate:'0 0',opacity:0}
      ],'page',{easing:motion.easing(0,true)});
      if (!travel) {flight.remove();return;}
      const reveal=motion.animate(bubble,[{opacity:0},{opacity:0,offset:.85},{opacity:1}],
        'page',{easing:motion.easing(0,true)});
      const cancel=()=>{
        if (stopFlight!==cancel) return;
        stopFlight=null;
        el.removeEventListener('pointerdown',cancel);
        el.removeEventListener('wheel',cancel);
        window.removeEventListener('resize',cancel);
        travel.cancel();reveal?.cancel();flight.remove();
      };
      stopFlight=cancel;
      el.addEventListener('pointerdown',cancel,{passive:true});
      el.addEventListener('wheel',cancel,{passive:true});
      window.addEventListener('resize',cancel);
      travel.finished.then(cancel,cancel);
    }
    inst.__measureSent = function (who, id, start,source) {
      if (!visible || !Number.isFinite(start) || start<0 || start>performance.now()+1 || !Number.isSafeInteger(id)) return;
      const row=inst.state.threads[who]?.find(m=>m.id===id);
      if (row?.from!=='me' || !row.operationId || row.srv) return;
      watchBubble(who,id,start,false,source);
    };
    inst.__measureReply = function (who, id, stamp) {
      if (!visible || document.hidden || !inChat() || inst.state.who!==who || !S.atLatest() ||
          !Number.isFinite(stamp) || !Number.isSafeInteger(id)) return;
      const start=stamp-performance.timeOrigin;
      if (!Number.isFinite(start) || start<0 || start>performance.now()+1) return;
      watchBubble(who,id,start,true);
    };
    function watchBubble(who,id,start,reply,source) {
      const round=visit, mounted=reply ? performance.now() : start;
      // Mark the first eligible send at dispatch. An older bubble coming
      // into view later cannot turn the second send into the first.
      const first=!reply && round!==sentVisit;
      if (first) sentVisit=round;
      const selector=(reply ? '.cr-their' : '.cr-mine')+' .xp-bub[data-xmid="'+id+'"]';
      let tries=0;
      function measure() {
        if (round!==visit || !visible || document.hidden || !inChat() || inst.state.who!==who ||
            (reply && !S.atLatest())) return;
        const el=listEl(), bubble=el?.querySelector(selector);
        if (bubble) {
          const r=bubble.getBoundingClientRect(), bounds=el.getBoundingClientRect();
          // For a message taller than the viewport the last line must be visible.
          if (r.height && bounds.height && r.bottom>bounds.top && r.bottom<=bounds.bottom+1 &&
              (r.top>=bounds.top-1 || r.height>bounds.height)) {
            const motion=window.WarmthMotion;
            if (motion && !motion.still() && r.height<=bounds.height) {
              if (!reply && source?.width) {
                flyFromInput(el,bubble,source,r,motion);
              } else if (reply) {
                motion.animate(bubble,[{scale:'.92',translate:'0 6px',opacity:.4},
                  {scale:'1',translate:'0 0',opacity:1}],'notification');
              }
            }
            const ms=performance.now()-start;
            try {
              const fluid=window.top.WarmthFluid;
              fluid?.note(reply ? 'reply-visible' : 'send-visible',ms);
              if (first) fluid?.note('send-entry',ms);
            } catch {}
            return;
          }
        }
        if (++tries<8 && performance.now()-mounted<5000) requestAnimationFrame(measure);
      }
      requestAnimationFrame(measure);
    }

    // 同一對話可接續上次閱讀，明確跳轉優先於自動復原
    var snap = { who: undefined, view: undefined };
    function sync() {
      var s = inst.state || {};
      if (s.view !== snap.view || s.who !== snap.who) {
        stopFlight?.();
        visit++;
        resetPaging();
        var entering = s.view === 'chat' && (snap.view !== 'chat' || s.who !== snap.who);
        if (entering && snap.who!==s.who && window.WarmthMotion && !WarmthMotion.still()) {
          const room=root.querySelector('.cr-room');
          for (const el of room?.querySelectorAll('.cr-who-av,.cr-who-n') || [])
            WarmthMotion.animate(el,[{opacity:.25,translate:'-8px 0'},{opacity:1,translate:'0 0'}],'page');
          const wall=room?.querySelector(':scope > div[aria-hidden="true"]');
          if (wall) WarmthMotion.animate(wall,[{opacity:0},{opacity:getComputedStyle(wall).opacity}],'theme');
        }
        snap.view = s.view; snap.who = s.who;
        if (entering) reading.enter(s.who); else reading.cancel();
        document.dispatchEvent(new Event('wos:chat-commit'));
      }
      S.follow();
    }
    var oCdu = inst.componentDidUpdate;
    inst.componentDidUpdate = function () {
      var r = oCdu ? oCdu.apply(this, arguments) : undefined;
      try { sync(); } catch (e) { console.warn('[聊天捲動]', e); }
      return r;
    };

    // 新訊息：你送出的 → 跳到最新；別人的 → 停在最新就跟著，不然算進「N 則新訊息」
    var oPush = inst.push;
    if (typeof oPush === 'function') inst.push = function (who, list) {
      var r = oPush.apply(this, arguments);
      try {
        var s = inst.state || {};
        if (who === s.who && s.view === 'chat' && Array.isArray(list)) {
          if (list.some(function (m) { return m && m.from === 'me'; })) { latest(); S.sent(); }
          else S.added(list.filter(function (m) { return m && !m.divider; }).length);
        }
      } catch (e) { console.warn('[聊天捲動]', e); }
      return r;
    };

    // 原本的 toBottom()（打開聊天、vn.js 關掉視覺小說模式時會叫）：停在最新才捲
    inst.toBottom = function () { S.follow(); };

    // ---------- 往上翻再補：長對話只裝最新 60 則，快滑到頂才一頁一頁補更早的（資料在 os/adapters.js 的 __loadOlder） ----------
    // 補的時候原本最上面那一則要留在原地（瀏覽器的捲動錨點在捲到最頂時不作用、Safari 完全沒有，所以自己對位置）。
    // 看完回到最新、或離開聊天室：收回只留最新 60 則，免得幾百則一直留在頁面上拖慢打字。
    var KEEP = 60, TRIM_AT = 110, older = { job: null, anchor: null, trimT: 0 };
    // 引用、搜尋、回到最新和送出訊息都有明確的目的地。保留進行中的
    // 載入，但別讓補頁後的第二次位置校正把畫面拉回原來的閱讀點。
    function latest() { older.anchor = null; reading.latest(); }
    function release() { older.anchor = null; return reading.release(); }
    function listEl() { return document.getElementById('msglist'); }
    function scaleOf(el) { var r = el.getBoundingClientRect(); return (el.offsetHeight && r.height / el.offsetHeight) || 1; }
    function firstMsg(el) { var l = el.querySelectorAll('[data-xmid]'); for (var i = 0; i < l.length; i++) { if (l[i].getClientRects().length) return l[i]; } return null; }
    function threadLen() { var s = inst.state || {}; return ((s.threads || {})[s.who] || []).length; }
    function mark() {
      var el = listEl(), f = el && firstMsg(el);
      older.anchor = f ? { node:f, who:inst.state.who, el: el, id: f.getAttribute('data-xmid'), y: f.getBoundingClientRect().top - el.getBoundingClientRect().top } : null;
    }
    function settle() {
      var a = older.anchor; if (!a) return;
      var el = listEl(); if (inst.state.who !== a.who || el !== a.el) { older.anchor = null; return; }
      var f = a.node;
      if (!f || !f.isConnected || f.getAttribute('data-xmid') !== a.id) {
        f = null;
        for (var node of el.querySelectorAll('[data-xmid]')) {
          if (node.getAttribute('data-xmid') === a.id && node.getClientRects().length) { f = node; a.node = node; break; }
        }
      }
      if (!f) return;
      var d = (f.getBoundingClientRect().top - el.getBoundingClientRect().top - a.y) / scaleOf(el);
      if (Math.abs(d) >= 1) el.scrollTop += d;
    }
    function busyUi() { var r = W.root(); return !!(r && r.classList && r.classList.contains('xo-multi')); }
    // 頂端的小提示：載入中／已經是最早的訊息／載入失敗＋重試（以前失敗不出聲，看起來像「沒有更早的」）
    var tip = null, tipT = 0;
    function showTip(kind, text) {
      clearTimeout(tipT);
      if (!kind) {
        if (tip) { tip.style.opacity = '0'; tip.style.pointerEvents = 'none'; tip.replaceChildren(); }
        return;
      }
      var r = W.root(); if (!r) return;
      if (!tip || tip.parentNode !== r) {
        tip = document.createElement('div'); tip.className = 'yw-older'; tip.setAttribute('role', 'status');
        tip.style.cssText = 'position:absolute;left:50%;top:calc(env(safe-area-inset-top,0px) + 76px);z-index:30;transform:translateX(-50%);display:flex;align-items:center;gap:6px;width:max-content;max-width:calc(100% - 32px);box-sizing:border-box;padding:5px 5px 5px 14px;border-radius:17px;font-size:12.5px;line-height:18px;background:rgba(26,30,44,.9);color:#F2F5FF;-webkit-backdrop-filter:blur(12px);backdrop-filter:blur(12px);box-shadow:0 8px 22px -12px rgba(0,0,0,.55);opacity:0;transition:opacity .16s;pointer-events:none';
        r.appendChild(tip);
      }

      // 放在訊息列表頂端下面一點；頂上還蓋著別的東西（示範模式的提醒條、通話膠囊…）就再往下
      try {
        var L = listEl(), rr = r.getBoundingClientRect(), k = (r.offsetHeight && rr.height / r.offsetHeight) || 1;
        if (L) {
          var lr = L.getBoundingClientRect(), y = lr.top + 10 * k, cx = lr.left + lr.width / 2;
          var over = document.elementsFromPoint ? document.elementsFromPoint(cx, y + 4) : [];
          for (var i = 0; i < over.length; i++) { var o = over[i]; if (o === tip || tip.contains(o) || L.contains(o) || o === L || o.contains(L)) continue; var ob = o.getBoundingClientRect(); if (ob.bottom > y && ob.height < lr.height / 2) y = ob.bottom + 8 * k; }
          tip.style.top = Math.round((y - rr.top) / k) + 'px';
        }
      } catch (e) { /* 用預設位置 */ }
      tip.innerHTML = '<span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;padding:2px ' + (kind === 'err' ? '4px' : '9px') + ' 2px 0">' + String(text).replace(/[&<>]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c]; }) + '</span>' +
        (kind === 'err' ? '<button type="button" style="flex:none;height:28px;padding:0 13px;border-radius:14px;font-weight:700;font-size:12.5px;white-space:nowrap;background:#F2F5FF;color:#1A1E2C">重試</button>' : '');
      tip.style.opacity = '1'; tip.style.pointerEvents = kind === 'err' ? 'auto' : 'none';
      var b = tip.querySelector('button'); if (b) b.onclick = function () { showTip(''); wantOlder(true); };
      if (kind === 'end') tipT = setTimeout(function () { showTip(''); }, 1600);
    }
    var endShown = '';
    // Each visit owns its page, delayed indicator and alignment frames. Even
    // returning to the same chat cannot let an earlier visit unlock this one.
    function resetPaging() {
      const job = older.job;
      older.job = null;
      older.anchor = null;
      clearTimeout(older.trimT);
      endShown = '';
      showTip('');
      if (!job) return;
      clearTimeout(job.slow);
      cancelAnimationFrame(job.frame);
      job.controller.abort();
    }
    window.addEventListener('wos:discard',resetPaging);
    window.addEventListener('pagehide',resetPaging);
    inst.__retryOlder = () => wantOlder(true);
    function wantOlder(retry) {
      var el = listEl(), s = inst.state || {};
      if (!el || snap.who !== s.who || snap.view !== s.view || older.job || reading.active() || !inChat() || !inst.__loadOlder) return;
      if (!retry && (S.atLatest() || inst.__threadStatus?.(s.who)==='older')) return;
      if (!retry && el.scrollTop > Math.max(700, el.clientHeight * 1.5)) return;
      if (inst.__olderEnd && inst.__olderEnd(s.who)) {
        if (el.scrollTop < 4 && endShown !== s.who) { endShown = s.who; showTip('end', '已經是最早的訊息'); }
        return;
      }
      const who = s.who, job = older.job = {controller:new AbortController()};
      const active = () => older.job === job && inst.state.who === who && inChat();
      job.slow = setTimeout(function () { if (active()) showTip('load', '正在載入更早的訊息…'); }, 260);
      inst.__loadOlder(who, { signal:job.controller.signal, rejectOnError:true, before:() => { if (active()) mark(); } }).then(function (n) {
        if (!active()) return;
        clearTimeout(job.slow); showTip('');
        if (!n) { older.anchor = null; older.job = null; return; }
        // 位置是在 componentDidUpdate 裡對的（下面，畫面更新的同一格、還沒畫出來之前）。
        // React 可能晚一點才真的更新畫面，所以這裡等到新的那一頁出現在最上面，再對一次（圖片還沒有高度時會差幾 px）才放手。
        var tries = 0;
        (function wait() {
          if (!active()) return;
          var el = listEl(), a = older.anchor, f = el && firstMsg(el);
          var drawn = !a || !f || f.getAttribute('data-xmid') !== a.id;
          settle();
          job.frame = requestAnimationFrame(drawn || ++tries > 30 ? function () {
            if (!active()) return;
            settle(); older.anchor = null; older.job = null; wantOlder();
          } : wait);
        })();
      }, function (e) {
        if (!active()) return;
        clearTimeout(job.slow); older.anchor = null; older.job = null;
        showTip('err', !navigator.onLine ? '沒有網路，載不到更早的訊息' : '載不到更早的訊息：' + ((e && e.message) || '不明原因'));
      });
    }
    function wantTrim() {
      clearTimeout(older.trimT);
      if (older.job || threadLen() < TRIM_AT) return;
      older.trimT = setTimeout(function () {
        if (older.job || !inst.__trimThread || threadLen() < TRIM_AT || busyUi()) return;
        var s = inst.state || {};
        if (inChat() && !S.atLatest()) return;   // 還在看舊的：不收
        inst.__trimThread(s.who, KEEP);
      }, 900);
    }
    function paginate(atLatest) {
      if (atLatest) wantTrim();
      else { clearTimeout(older.trimT); wantOlder(); }
    }
    var oCdu2 = inst.componentDidUpdate, lastWho = (inst.state || {}).who, lastView = (inst.state || {}).view;
    inst.componentDidUpdate = function () {
      var r = oCdu2 ? oCdu2.apply(this, arguments) : undefined;
      try {
        if (older.anchor) settle();
        var s = inst.state || {};
        if (s.who !== lastWho || s.view !== lastView) {
          // 離開聊天室、換人：把剛剛那一個對話收回最新 60 則
          var prev = lastWho, was = lastView; lastWho = s.who; lastView = s.view;
          if (was === 'chat' && inst.__trimThread && ((s.threads || {})[prev] || []).length >= TRIM_AT) setTimeout(function () { var n = inst.state || {}; if (!(n.view === 'chat' && n.who === prev)) inst.__trimThread(prev, KEEP); }, 600);
        }
      } catch (e) { console.warn('[聊天捲動]', e); }
      return r;
    };

    // 其他功能要捲到某一則（搜尋結果跳到那則訊息）時先叫 release()，免得被拉回最新
    W.chatScroll = {...S,
      force() { latest(); S.force(); },
      // A cold search can see the thread data before componentDidUpdate
      // commits that conversation's scrolling and reading position.
      readyFor:key=>snap.view==='chat' && snap.who===key,
      capture:reading.capture,
      release
    };
    sync();
  });
})();
