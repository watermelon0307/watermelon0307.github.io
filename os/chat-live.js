/* 聊天室：連發、思路、聯網搜索、動效、選項卡（WARMTH OS · 一對一聊天，2026-12-11）
   - 連發：你一口氣傳好幾則，TA 等你說完再一起回（後端 index.app.js 的 ywBurst*）。
     自動：後端看你最後一句像不像說完了（why：done 馬上／end 問號句號／more 逗號、「然後」→ 多等／pic 傳圖），再加上你平常連發的節奏。
     自動：只有等候中的同一批次才通知後端正在輸入，最多每 2 秒續一次。每次延長到當下 4 秒後，最晚不超過末則送出後 20 秒。
     手動：輸入框上方一直有「說完了」，按了才回（POST /api/conversations/:id/burst）。等待中的那一條藥丸顯示已經傳了幾則。
   - 思路：回覆上方一條折起來的「思路」，點開看 TA 心裡怎麼想（[[think]] 那一行、模型的思考）和這一輪想起的記憶（後端 kind = thinking）。
   - 聯網搜索：TA 用 web_search 查過的，一張卡寫清楚：搜了什麼、用哪個搜尋、引用了哪一條（點開原網頁）、全部結果（後端 kind = tool、meta.search）。
   - 動效：新訊息從下面升起來（你的從輸入框飛上去），表情面板、表情包面板從按鈕冒出來、表情一顆顆跳出來；系統「減少動態」時不動。
   - 選項卡：TA 出的題（[[choice]]）一張張擺開，點選、多選，按「發出」才送（POST /api/messages/:id/choice）。
   聊天設定（chat-menu.js）可以分別關掉：連發（自動／手動／關）、思路、選項卡、聯網搜索，存在對話的 settings。
   模板欄位在 Main.dc.html 的 m.xThink／m.xSearch／m.xChoice 區塊，樣式在 chat-live.css。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__xlChat) return;
  window.__xlChat = true;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xl) return;
    var root = W.root();
    if (!root || !W.live) return;
    inst.__xl = true;

    var motion;
    try { motion=matchMedia('(prefers-reduced-motion: reduce)'); } catch (e) {}
    function reduced() { return !!motion?.matches; }
    function lowPower() { try { return localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } }
    function live() { return inst.__live || null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function nameOf(who) { var c = chOf(who); return (c && c.name) || 'TA'; }
    function thread(who) { return (inst.state.threads && inst.state.threads[who]) || []; }
    function keyOf(m) { return String(m.sid || m.id); }
    function byKey(who, k) { var l = thread(who); for (var i = 0; i < l.length; i++) if (keyOf(l[i]) === String(k) || String(l[i].id) === String(k)) return l[i]; return null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function setOf(who) { var c = convOf(who); return (c && c.settings) || {}; }
    function optOn(who, k) { return setOf(who)[k] !== false; }
    function burstMode(who) { var v = setOf(who).burst; return v === 'manual' || v === 'off' ? v : 'auto'; }
    function cut(s, n) { var a = Array.from(String(s || '')); return a.length > n ? a.slice(0, n).join('') + '…' : a.join(''); }

    var openT = {}, openW = {}, openO = {}, pick = {}, busy = {};

    // ============================================================
    // 畫面欄位
    // ============================================================
    function paintThink(vm, m, who) {
      vm.xid = String(m.id);
      var T = m.think || {}, k = keyOf(m), op = !!openT[k], mems = optOn(who, 'memShow') ? (T.mems || []).filter(Boolean) : [];   // 聊天設定「想起的記憶：不顯示」＝TA 照樣會想起、會用，只是這裡不寫出來
      if (!optOn(who, 'think') || (!T.note && !T.thinking && !mems.length)) { Object.assign(vm, { isSys: false, xThink: false }); return; }
      var head = T.thinking ? (T.label || '想了一下') : '思路';
      var label = head + (T.note && !op ? '：' + cut(T.note, 14) : '') + (mems.length ? ' · 想起 ' + mems.length + ' 段記憶' : '');
      if (!T.note && !T.thinking) label = '想起了 ' + mems.length + ' 段記憶';
      Object.assign(vm, {
        isSys: false, xThink: true, xtOpen: op, xtOpenA: op ? 'true' : 'false', xtLabel: label,
        xtNoteOn: !!T.note, xtNote: T.note || '', xtRawOn: !!T.thinking, xtRaw: T.thinking || '',
        xtMemOn: mems.length > 0, xtMems: mems.map(function (t) { return { t: t, plain: true, tap: false }; }),   // chat-tidy.js 會把記憶館裡有的那幾段換成可以點的
        xtAria: nameOf(who) + ' 的思路' + (mems.length ? '，想起了 ' + mems.length + ' 段記憶' : '') + '，' + (op ? '點一下收起' : '點一下展開')
      });
    }
    function paintSearch(vm, m, who) {
      vm.xid = String(m.id);
      var S = m.search || {}, k = keyOf(m), items = Array.isArray(S.items) ? S.items : [], cited = (Array.isArray(S.cited) ? S.cited : []).filter(function (n) { return n >= 1 && n <= items.length; });
      var op = !!openW[k], c0 = cited.length ? items[cited[0] - 1] : null, note = '';
      var b0 = +S.base || 0;
      if (!items.length && S.dup) note = '找到的都是上面已經列過的';
      else if (!items.length) note = S.err === 'off' ? '這台裝置現在不能上網查資料' : /official:daily/.test(S.err || '') ? '今天的搜尋次數用完了，明天再查' : /official:too_fast/.test(S.err || '') ? '查得太頻繁了，等一下再試' : /official:login/.test(S.err || '') ? '登入餘溫後才能搜尋' : S.err ? '搜尋服務暫時連不上' : '沒有找到結果';
      else if (!S.done) note = '正在看結果…';
      else if (!c0) note = '看了 ' + items.length + ' 條結果，沒有直接引用哪一條';
      Object.assign(vm, {
        isSys: false, xSearch: true, xwCls: (S.done ? '' : 'xw-wait') + (items.length ? '' : ' xw-none'),
        xwWho: nameOf(who) + (S.auto ? ' 自己去查了' : ' 搜了'), xwQ: S.q || '', xwEngine: S.engine || '',
        xwCiteOn: !!c0, xwCiteN: c0 ? '引用了第 ' + (b0 + cited[0]) + ' 條' + (cited.length > 1 ? '（共 ' + cited.length + ' 條）' : '') : '',
        xwCiteT: c0 ? c0.t : '', xwCiteS: c0 ? cut(c0.s, 90) : '', xwCiteSrc: c0 ? (c0.src || '') + (c0.d ? ' · ' + c0.d : '') : '', xwCiteU: c0 ? c0.u : '',
        xwCiteAria: c0 ? '引用的來源：' + c0.t + '，' + (c0.src || '') + '，點一下打開網頁' : '',
        xwNoteOn: !!note, xwNote: note,
        xwMoreOn: items.length > 0, xwOpen: op && items.length > 0, xwOpenA: op ? 'true' : 'false', xwMoreT: op ? '收起' : '全部 ' + items.length + ' 條結果',
        xwItems: items.map(function (x, j) {
          var on = cited.indexOf(j + 1) >= 0;
          return { n: b0 + j + 1, t: x.t || '', s: cut(x.s, 80), src: (x.src || '') + (x.d ? ' · ' + x.d : '') + (on ? ' · 有引用' : ''), u: x.u || '', cls: on ? 'xw-c' : '', aria: '第 ' + (b0 + j + 1) + ' 條：' + (x.t || '') + (on ? '（有引用）' : '') + '，點一下打開網頁' };
        }),
        xwAria: nameOf(who) + ' 搜了「' + (S.q || '') + '」' + (c0 ? '，引用了「' + c0.t + '」' : '')
      });
    }
    // 操作卡片：TA 這一步用了什麼工具；一行小卡，點開看參數與結果（沒有細節的舊紀錄只有那一行）
    var OPST = { done: '完成', fail: '沒有做成', denied: '你沒有答應', blocked: '沒有執行' };
    function paintOp(vm, m, who) {
      vm.xid = String(m.id);
      if (!optOn(who, 'ops')) { Object.assign(vm, { isSys: false, xOp: false }); return; }
      var O = m.op || {}, items = Array.isArray(O.items) ? O.items : [], k = keyOf(m), op = !!openO[k] && items.length > 0;
      Object.assign(vm, {
        isSys: false, xOp: true, xaCls: (O.ok ? '' : 'xa-bad') + (items.length ? '' : ' xa-flat'), xaT: String(m.text || ''), xaIc: O.ok ? 'M5 12.5l4.4 4.4L19 7.3' : 'M12 6.5v7M12 17.2v.3',
        xaMore: items.length > 0, xaOpen: op, xaOpenA: op ? 'true' : 'false', xaAria: String(m.text || '') + (items.length ? '，' + (op ? '點一下收起' : '點一下看做了什麼') : ''),
        xaItems: op ? items.map(function (x) {
          var a = Array.isArray(x.a) ? x.a : [], st = x.st || (O.ok ? 'done' : 'fail');
          return { n: String(x.n || '工具'), st: OPST[st] || '', stc: st === 'done' ? '' : 'bad', aOn: a.length > 0, a: a.map(function (p) { return { k: String(p[0] || ''), v: String(p[1] == null ? '' : p[1]) }; }), rOn: !!x.r, r: String(x.r || ''), noneOn: !a.length && !x.r };
        }) : []
      });
    }
    // 句尾的引用號：點了列出這一則用到的來源，再點才打開網頁
    function openRefs(m) {
      var X = inst.__xmApi, l = m.refs || [];
      if (!l.length) return;
      if (!X || !X.openSheet) { openUrl(l[0].u); return; }
      X.openSheet('<div class="xm-peek"><b>這一則用到的來源</b><p>TA 上網查到的，點一下打開原網頁</p></div><div class="xrf-list">' + l.map(function (r, i) {
        return '<button type="button" class="xrf-it" data-xm="go" data-i="' + i + '"><i>' + r.n + '</i><span><b>' + X.esc(r.t || r.src) + '</b>' + (r.s ? '<small>' + X.esc(cut(r.s, 80)) + '</small>' : '') + '<em>' + X.esc(r.src) + '</em></span></button>';
      }).join('') + '</div>', '引用來源', function (k, b) { if (k === 'go') { var r = l[+b.getAttribute('data-i')]; if (r) openUrl(r.u); } });
    }
    var LETTER = 'ABCDEF';
    function paintChoice(vm, m, who) {
      vm.xid = String(m.id);
      var C = m.choice || {}, k = keyOf(m), opts = C.opts || [], done = C.st === 'done', sel = done ? (C.picked || []) : (pick[k] || []), b = !!busy[k];
      if (!opts.length) { Object.assign(vm, { isSys: true }); return; }
      var picked = sel.map(function (j) { return opts[j]; }).filter(Boolean).concat(done && C.other ? [C.other] : []);
      Object.assign(vm, {
        isSys: false, xChoice: true, xcCls: (done ? 'xc-done' : '') + (b ? ' xc-busy' : ''), xcQ: C.q || '',
        xcTag: done ? '已回答' : C.multi ? '可多選' : '選一個',
        xcOpts: opts.map(function (t, j) {
          var on = sel.indexOf(j) >= 0;
          return { k: j, t: t, letter: LETTER[j] || String(j + 1), on: on ? 'true' : 'false', cls: (on ? 'on' : '') + (done && !on ? ' off' : ''), d: (j * 60) + 'ms', aria: LETTER[j] + '：' + t + (on ? '（已選）' : '') };
        }),
        xcHint: done ? '你選了：' + picked.join('、') : sel.length ? (C.multi ? '已選 ' + sel.length + ' 個，可以再選' : '選好了就發出') : (C.multi ? '可以選好幾個' : '點一張卡'),
        xcSendOn: !done, xcSendT: b ? '發送中…' : '發出', xcSendDis: sel.length && !b ? 'false' : 'true', xcSendCls: sel.length && !b ? '' : 'dis',
        xcAria: nameOf(who) + ' 出的題：' + (C.q || '') + '。選項：' + opts.join('、') + (done ? '。你選了' + picked.join('、') : '')
      });
    }

    // ============================================================
    // 包一層 renderVals：新訊息的動效 class、三種卡片的欄位、連發的藥丸
    // ============================================================
    // Only animate a new tail, never an initial page, jump or prepend. Keep
    // just the previous edge and at most 24 short-lived IDs in this visit.
    var edgeRoom=null, edge=null, blank=false, fresh=new Map();
    function sameRow(m) {
      return m && ((edge.sid && edge.sid===m.sid) || (edge.id!=null && edge.id===m.id));
    }
    function arrivals(s,list,now) {
      var room=foreground && s.view==='chat' && (convOf(s.who)?.id || s.who);
      if (!room || edgeRoom!==room || reduced()) fresh.clear();
      else {
        for (var [key,at] of fresh) if (now-at>=1100) fresh.delete(key);
        if (list.length && (edge || blank)) {
          var i=list.length-1;
          if (edge) while (i>=0 && !sameRow(list[i])) i--;
          if ((blank || i>=0) && i<list.length-1 && !lowPower()) {
            var start=blank ? 0 : i+1;
            for (var n=Math.max(start,list.length-24); n<list.length; n++) {
              var m=list[n];
              if (!m || m.id==null) continue;
              fresh.set(m.id,now);
              if (fresh.size>24) fresh.delete(fresh.keys().next().value);
            }
          }
        }
      }
      edgeRoom=room;
      var last=room && list[list.length-1];
      edge=last ? {id:last.id,sid:last.sid} : null;
      blank=room && !list.length && inst.__threadLoaded?.(s.who);
    }
    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try {
        var s = inst.state, who = s.who, list = thread(who), now = Date.now();
        if (v && Array.isArray(v.msgs)) {
          arrivals(s,list,now);
          v.msgs.forEach(function (vm, i) {
            var m = list[i];
            if (!vm || !m) return;
            var fr = fresh.size && fresh.has(m.id);
            if (fr && (vm.mine || vm.theirs)) vm.csG = String(vm.csG || '') + (vm.mine ? ' xm-rise xm-me' : ' xm-rise');
            vm.xlCls = fr ? 'xm-rise' : '';
            if (m.xk === 'think') paintThink(vm, m, who);
            else if (m.xk === 'search') paintSearch(vm, m, who);
            else if (m.xk === 'op') paintOp(vm, m, who);
            else if (m.xk === 'choice') paintChoice(vm, m, who);
            vm.xRefOn = !!(m.refs && m.refs.length && vm.bub !== false && !vm.xStream);
            if (vm.xRefOn) { vm.xRefs = m.refs.map(function (r) { return { n: r.n }; }); vm.xRefA = '看來源：' + m.refs.map(function (r) { return '第 ' + r.n + ' 條 ' + (r.src || r.t); }).join('、'); }
          });
        }
        if (s.view==='chat' || showing) schedulePill();
      } catch (e) { console.warn('[chat-live]', e); }
      return v;
    };

    // ============================================================
    // 點擊：展開思路、搜尋結果、打開網頁、選項卡
    // ============================================================
    function openUrl(u) {
      if (!/^https:\/\//.test(String(u || ''))) return;
      try { var w = window.top.open(u, '_blank', 'noopener'); if (w) return; } catch (e) { /* 跨來源 */ }
      try { window.open(u, '_blank', 'noopener'); } catch (e) { flash('打不開這個網頁'); }
    }
    function sendChoice(who, m) {
      var k = keyOf(m), sel = (pick[k] || []).slice();
      if (busy[k]) return;
      if (!sel.length) { flash(m.choice && m.choice.multi ? '先選一個或好幾個' : '先選一個'); return; }
      if (!m.sid) { flash('這張卡還沒存好，等一下再試'); return; }
      busy[k] = 1; refresh();
      W.api('/api/messages/' + encodeURIComponent(m.sid) + '/choice', { body: { pick: sel } }).then(function (r) {
        delete busy[k];
        // 卡片和你的訊息都會從後端事件進來；這裡先把卡片標好，免得閃一下
        var th = Object.assign({}, inst.state.threads);
        th[who] = (th[who] || []).map(function (x) { return x === m || x.sid === m.sid ? Object.assign({}, x, { choice: Object.assign({}, x.choice, { st: 'done', picked: sel }) }) : x; });
        delete pick[k];
        inst.setState({ threads: th });
        void r;
      }, function (e) { delete busy[k]; refresh(); flash('沒有送出：' + (e && e.message ? e.message : '連線失敗')); });
    }
    // 引用號是泡泡（按鈕）裡的小字，不能再放一顆按鈕：鍵盤的 Enter、空白鍵另外接
    root.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('xrf')) { e.preventDefault(); e.stopPropagation(); e.target.click(); }
    }, true);
    root.addEventListener('click', function (e) {
      var b = e.target.closest && e.target.closest('[data-xl]');
      if (!b || !root.contains(b)) return;
      var a = b.getAttribute('data-xl'), who = inst.state.who, k = b.getAttribute('data-xid'), m = k ? byKey(who, k) : null;
      e.preventDefault(); e.stopPropagation();
      if (a === 'open') { openUrl(b.getAttribute('data-u')); return; }
      if (!m) return;
      if (a === 'think') { openT[keyOf(m)] = !openT[keyOf(m)]; refresh(); return; }
      if (a === 'op') { openO[keyOf(m)] = !openO[keyOf(m)]; refresh(); return; }
      if (a === 'refs') { openRefs(m); return; }
      if (a === 'list') { openW[keyOf(m)] = !openW[keyOf(m)]; refresh(); return; }
      if (a === 'pick') {
        var C = m.choice || {}, kk = keyOf(m), j = +b.getAttribute('data-k');
        if (C.st === 'done' || busy[kk] || !(j >= 0)) return;
        var cur = (pick[kk] || []).slice(), at = cur.indexOf(j);
        if (C.multi) { if (at >= 0) cur.splice(at, 1); else cur.push(j); cur.sort(); }
        else cur = at >= 0 ? [] : [j];
        pick[kk] = cur;
        try { if (navigator.vibrate) navigator.vibrate(8); } catch (x) { /* 略過 */ }
        refresh(); return;
      }
      if (a === 'send') { sendChoice(who, m); return; }
    }, true);

    // ============================================================
    // 連發：還在打字、等你說完的藥丸
    // ============================================================
    var bq = Object.create(null), sending = Object.create(null);
    var foreground = true, showing = null, read = null, shownBatch = null;
    var draftAt = 0, composing = false;
    var pill = null, pillTxt = null, pillBtn = null, pillBar = null, lastOn = 0, typingRoom = null;
    function curConv() { var c = inst.state.view === 'chat' ? convOf(inst.state.who) : null; return c && c.type !== 'group' ? c : null; }
    // This transient view is scoped to the foreground room, never a message.
    let mirror=null, folded=false;
    function clearMirror() {
      if (!mirror) return;
      cancelAnimationFrame(mirror.frame);
      mirror.node.remove();
      mirror=null;
    }
    function mirrorCurrent(item) {
      const room=curConv();
      return foreground && !document.hidden && W.isCurrentProfile() && W.draftOwner()===item.owner &&
        room?.id===item.conversationId && room.settings?.mirror===true && item.sender===chOf(inst.state.who)?.id;
    }
    W.on(ev=>{
      if (ev?.type!=='typing_mirror') return;
      if (!ev.text) {
        if (mirror?.generation===ev.generation) clearMirror();
        return;
      }
      const item={...ev,owner:W.draftOwner()}, foot=root.querySelector('.cr-foot');
      if (!foot || !mirrorCurrent(item)) return;
      clearMirror();
      const node=item.node=document.createElement('section');
      node.className='xn-mirror';
      node.innerHTML='<button type="button"><i aria-hidden="true"></i>輸入預覽<span></span></button><div dir="auto"></div>';
      const btn=node.firstChild, line=node.lastChild;
      function fold() {
        line.hidden=folded;
        btn.setAttribute('aria-expanded',String(!folded));
        btn.lastChild.textContent=folded?'展開':'收起';
      }
      btn.onclick=()=>{folded=!folded;fold();};
      fold();
      foot.prepend(node);
      mirror=item;
      const chars=Intl.Segmenter ? Array.from(new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(ev.text),v=>v.segment) : Array.from(ev.text);
      const start=performance.now();
      let last=0;
      function paint(now) {
        if (mirror!==item) return;
        if (!mirrorCurrent(item) || !node.isConnected || now-start>ev.duration+500) return clearMirror();
        const count=reduced() || lowPower() ? chars.length : Math.min(chars.length,Math.max(1,Math.ceil(chars.length*(now-start)/(ev.duration-300))));
        if (count!==last) {
          line.textContent=chars.slice(0,count).join('');
          line.scrollTop=line.scrollHeight;
          last=count;
        }
        item.frame=requestAnimationFrame(paint);
      }
      paint(start);
    });
    document.addEventListener('visibilitychange',()=>{if(document.hidden) clearMirror();});
    function cancelRead(id) {
      if (!read || read.id!==id) return;
      var ticket=read;
      read=null;
      clearTimeout(ticket.retry);
      ticket.controller.abort();
    }
    // Work from the committed room, not the previewed character during
    // render. Re-entering the same chat needs a fresh count, too.
    function followRoom(id) {
      if (showing===id) return;
      cancelRead(showing);
      if (showing && !sending[showing]) delete bq[showing];
      showing=id;
      typingRoom=null;
      draftAt=0;
      composing=false;
      if (!id || sending[id]) return;
      var ticket=read={id:id,controller:new AbortController()};
      function fetchCount(retry) {
        if (read!==ticket) return;
        if (!foreground || curConv()?.id!==id) { cancelRead(id); return; }
        W.api('/api/conversations/' + encodeURIComponent(id) + '/burst',{signal:ticket.controller.signal}).then(function (r) {
          if (read!==ticket) return;
          read=null;
          if (!foreground || curConv()?.id!==id) return;
          if (r?.n) bq[id]=r; else delete bq[id];
          schedulePill();
        }, function (error) {
          if (read!==ticket) return;
          // Only the read is retried. "說完了" always needs an explicit tap.
          var status=error?.status;
          if (!retry && error?.name!=='AbortError' && (!status || status===408 || status>=500)) {
            ticket.retry=setTimeout(fetchCount,550,true);
          } else read=null;
        });
      }
      fetchCount(false);
    }
    W.on(function (ev) {
      if (!ev || ev.type !== 'burst' || !ev.conversationId) return;
      var id=ev.conversationId;
      cancelRead(id);
      if (!sending[id] && (!foreground || id!==curConv()?.id)) return;
      // A send clears the server-side typing hold. The first input of
      // the next message must not inherit the previous two-second throttle.
      if (typingRoom===id && (!ev.n || ev.batch!==bq[id]?.batch)) typingRoom=null;
      if (ev.n) bq[id]=ev; else delete bq[id];
      schedulePill();
    });
    function ping(on) {
      var c = curConv();
      var q = c && bq[c.id];
      if (!foreground || !q?.n || q.mode !== 'auto' || burstMode(inst.state.who) !== 'auto') return;
      typingRoom = on ? c.id : null; lastOn = on ? Date.now() : 0;
      W.api('/api/conversations/' + encodeURIComponent(c.id) + '/typing', { body: { on: !!on, batch:q.batch } }).catch(function () { /* 舊版後端 */ });
    }
    function typing(e) {
      if (!foreground || e.target?.id !== 'draft') return;
      composing = e.type==='compositionstart' || !!e.isComposing;
      var has = composing || !!String(e.target.value || '').trim();
      draftAt = has ? Date.now() : 0;
      var typingOn = typingRoom && typingRoom===curConv()?.id;
      if (has && (!typingOn || Date.now() - lastOn > 2000)) ping(true);
      else if (!has && typingOn) ping(false);
    }
    for (const event of ['input','compositionstart','compositionend']) root.addEventListener(event, typing, true);
    root.addEventListener('focusout', function (e) { if (e.target && e.target.id === 'draft' && typingRoom && typingRoom===curConv()?.id && !String(e.target.value || '').trim()) ping(false); }, true);
    function goNow() {
      var c = curConv();
      if (!foreground || !c || c.id!==showing || !pill?.classList.contains('on') || !bq[c.id] || sending[c.id]) return;
      if (shownBatch !== bq[c.id].batch) { paintPill(); return; }
      var id = c.id, batch = sending[id] = bq[id];
      cancelRead(id);
      if (pillBtn) pillBtn.disabled = true;
      W.api('/api/conversations/' + encodeURIComponent(id) + '/burst', { body: { batch:batch.batch } }).then(function (r) {
        delete sending[id];
        // The next batch may already have arrived while the acknowledgement
        // was in flight. Only clear the one the user actually submitted.
        if (bq[id]===batch || showing!==id) delete bq[id];
        if (!foreground || curConv()?.id!==id) return;
        paintPill();
        if (r && !r.went && !bq[id]) {
          // A delayed submit may have lost a race with another surface.
          // Re-read the current batch without automatically sending it.
          if (batch.batch) { followRoom(null); followRoom(id); }
          flash('這一批沒有需要再送出的訊息');
        }
      }, function (e) {
        delete sending[id];
        if (!foreground || curConv()?.id!==id) { delete bq[id]; return; }
        paintPill();
        flash('沒有送出：' + (e && e.message ? e.message : '連線失敗'));
      });
    }
    var pillRaf = 0, revealRaf = 0, countdown = 0;
    function schedulePill() {
      if (!foreground || pillRaf) return;
      pillRaf = requestAnimationFrame(function () { pillRaf = 0; paintPill(); });
    }
    W.onVisibility?.(active=>{
      foreground=active;
      if (!active) clearMirror();
      if (active) { schedulePill(); return; }
      fresh.clear(); edge=null; edgeRoom=null; blank=false;
      followRoom(null);
      if (pillRaf) cancelAnimationFrame(pillRaf);
      pillRaf=0;
      hidePill();
    });
    function hidePill() {
      if (revealRaf) { cancelAnimationFrame(revealRaf); revealRaf=0; }
      countdown=null;
      shownBatch=null;
      root.classList.remove('xl-pon');
      if (!pill || pill.getAttribute('aria-hidden')==='true') return;
      pill.classList.remove('on');
      pill.setAttribute('aria-hidden','true');
      pillBtn.disabled=true;
    }
    function paintPill() {
      if (!foreground) return;
      var c = curConv();
      followRoom(c?.id || null);
      var q = c ? bq[c.id] : null, mode = c ? burstMode(inst.state.who) : 'off';
      if (q && (q.mode === 'manual' || q.mode === 'auto' || q.mode === 'off')) mode = q.mode;
      // If a second draft arrived before the first send was acknowledged,
      // signal it once when its queue becomes visible. Never retain its text.
      if (mode === 'auto' && q?.n && draftAt && !typingRoom && Date.now()-draftAt < 2000) {
        var draft = root.querySelector('#draft');
        if (draft && (composing || String(draft.value || '').trim())) ping(true);
      }
      var show = !!(q && q.n && (mode === 'manual' || q.n >= 2 || q.why === 'more' || q.why === 'pic'));   // 自動：連發兩則以上，或你的話看起來還沒說完
      var foot = root.querySelector('.cr-foot');
      if (!show || !foot) { hidePill(); return; }
      shownBatch=q.batch;
      root.classList.add('xl-pon');
      if (!pill) {
        pill = document.createElement('div');
        pill.className = 'xl-burst';
        pill.setAttribute('role', 'status');
        pill.innerHTML = '<i class="xl-bd" aria-hidden="true"><b></b><b></b><b></b></i><span class="xl-bt"></span><button type="button" class="xl-bgo"></button><i class="xl-bar" aria-hidden="true"></i>';
        pillTxt = pill.querySelector('.xl-bt'); pillBtn = pill.querySelector('.xl-bgo'); pillBar = pill.querySelector('.xl-bar');
        pillBtn.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); goNow(); });
      }
      if (pill.parentNode !== foot) foot.appendChild(pill);
      if (pill.hasAttribute('aria-hidden')) pill.removeAttribute('aria-hidden');
      var nm = nameOf(inst.state.who);
      var label = mode === 'manual' ? nm + ' 在等你說完 · 已傳 ' + q.n + ' 則'
        : q.why === 'more' ? (q.n >= 2 ? '連發 ' + q.n + ' 則 · ' : '') + nm + ' 等你說下去…'
        : q.why === 'pic' && q.n === 1 ? nm + ' 等你傳完再回'
        : '連發 ' + q.n + ' 則 · ' + nm + ' 等你說完一起回';
      var button = mode === 'manual' ? '說完了' : '現在回';
      if (pillTxt.textContent !== label) pillTxt.textContent = label;
      if (pillBtn.textContent !== button) pillBtn.textContent = button;
      if (pillBtn.disabled !== !!sending[c.id]) pillBtn.disabled = !!sending[c.id];
      pill.classList.toggle('xl-man', mode === 'manual');
      // 自動模式：倒數條（你一打字就重來）
      var left = mode === 'auto' && q.until ? Math.max(0, q.until - Date.now()) : 0;
      var until = left > 0 && !reduced() ? q.until : 0;
      if (countdown !== until || !pillBar.style.animation) {
        countdown = until;
        pillBar.style.animation = 'none';
        if (until) { void pillBar.offsetWidth; pillBar.style.animation = 'xl-count ' + left + 'ms linear forwards'; }
      }
      if (!revealRaf && !pill.classList.contains('on')) revealRaf = requestAnimationFrame(function () {
        revealRaf = 0;
        if (foreground && curConv()?.id===showing && bq[showing]) pill.classList.add('on');
        else hidePill();
      });
    }
  });
})();
