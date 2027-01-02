/* 聊天列表 · 管理對話（window.WXM）：長按一段聊天，或往左滑，出現選項
   - 置頂／取消置頂：存在頁內後端的對話表（conversations.pinned，PUT /api/conversations/:id），跟著資料一起走雲端存檔。
   - 標為已讀：POST /api/conversations/:id/read。
   - 加星標：只有 Liquid UI 開著時（wx-liquid.js 的星標）。
   - 不顯示：從列表藏起來，不刪任何東西；有新訊息、或從通訊錄／搜尋點進去，就會再出現。
     名單存在 localStorage「warmth.wx.hidden」＝{ 對話 id: 藏起來的時間 }（warmth.* 會跟著雲端存檔走）。
   - 刪除聊天：二次確認後 POST /api/conversations/:id/wipe（index.app.js 的 ywWipeConv）——這段對話的訊息全部清掉、刪了不能復原；
     話題頻道（settings.branchOf）改走 /channel/delete，連那條頻道一起收掉。角色本身不會被刪。可以勾「也讓 TA 忘掉從這段對話記住的事」。訊息與記憶的向量索引（os/vecmem.js）跟著刪。刪完順便從列表藏起來。
   消息、主題版、Liquid UI、聊天介面排版（chat-styles.js）四種畫法都吃 wx.js 的 convs()，這裡只負責：哪些要藏、置頂排前面、手勢與選單。
   手勢：滑鼠和觸控都用 pointer 事件；往左滑時列加了 touch-action:pan-y，上下捲動照常交給瀏覽器（一開始往上下走就不算滑）。 */
(function () {
  'use strict';
  if (window.WXM) return;
  var HK = 'warmth.wx.hidden';

  function readHidden() { try { var o = JSON.parse(localStorage.getItem(HK) || '{}'); return o && typeof o === 'object' && !Array.isArray(o) ? o : {}; } catch (e) { return {}; } }
  function writeHidden(o) { try { if (Object.keys(o).length) localStorage.setItem(HK, JSON.stringify(o)); else localStorage.removeItem(HK); } catch (e) { /* 存不了就只在這次有效 */ } }
  function hide(id) { var o = readHidden(); o[id] = Date.now(); writeHidden(o); }
  function unhide(id) { var o = readHidden(); if (o[id]) { delete o[id]; writeHidden(o); return true; } return false; }
  function isHidden(id) { return !!readHidden()[id]; }
  function hiddenIds() {
    const hidden = readHidden();
    return new Set(Object.keys(hidden).filter(id => hidden[id]));
  }

  // wx.js 的 convs() 用：藏起來的拿掉（all＝true 時全部留著，例如通訊錄、搜尋）；置頂的排前面（其餘維持原本的時間順序）
  function arrange(list, all) {
    var o = readHidden(), dirty = false;
    var out = list.filter(function (c) {
      var h = o[c.id];
      if (!h) return true;
      if (c.ts > h) { delete o[c.id]; dirty = true; return true; }   // 藏起來之後又有新訊息：再出現
      return !!all;
    });
    if (dirty) writeHidden(o);
    return pinFirst(out);
  }
  function pinFirst(out) {
    var pin = out.filter(function (c) { return c.pinned; });
    // 置頂的先後照快捷面板裡拖好的順序；沒排過的照時間
    var ord = window.YWQuick && window.YWQuick.cfg().pinOrd;
    if (Array.isArray(ord) && ord.length && pin.length > 1) pin = pin.map(function (c, i) { var o = ord.indexOf(c.id); return [o < 0 ? 1e4 + i : o, c]; }).sort(function (a, b) { return a[0] - b[0]; }).map(function (x) { return x[1]; });
    return pin.length ? pin.concat(out.filter(function (c) { return !c.pinned; })) : out;
  }

  var CSS = [
    // 可以左滑的列：上下捲動交給瀏覽器、按住不要跳出系統選單
    '.wxm-sw{touch-action:pan-y;-webkit-touch-callout:none;-webkit-user-select:none;user-select:none}',
    '.wxm-moving{transition:none!important}',
    '.wxm-snap{transition:transform .28s cubic-bezier(.2,.9,.2,1)!important}',
    '.wxm-pinm{position:absolute;top:5px;right:7px;width:13px;height:13px;opacity:.55;pointer-events:none;z-index:2}',
    '.wxm-pinm svg{width:13px!important;height:13px!important;display:block;fill:currentColor;stroke:none}',
    // 左滑露出的按鈕條
    '.wxm-tray{position:fixed;z-index:2147482000;overflow:hidden;pointer-events:none}.wxm-acts{position:absolute;inset:0;display:flex;align-items:stretch;overflow:hidden;border-radius:0 16px 16px 0;pointer-events:auto}',
    '.wxm-acts button{flex:1 0 0;min-width:0;border:0;margin:0;padding:0 4px;color:#fff;font:600 13px/1.2 "Noto Sans TC",system-ui,sans-serif;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:4px;cursor:pointer}',
    '.wxm-acts button svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.9;stroke-linecap:round;stroke-linejoin:round}',
    '.wxm-rh{position:absolute;inset:0;overflow:hidden;pointer-events:none;display:flex;align-items:center;justify-content:center;gap:5px;flex-direction:column;color:#6C7F9B;font:600 12px/1 "Noto Sans TC",system-ui,sans-serif;white-space:nowrap;opacity:.55}.wxm-rh.on{opacity:1}.wxm-rh svg{width:20px;height:20px;fill:none;stroke:currentColor;stroke-width:2;stroke-linecap:round;stroke-linejoin:round}',
    '.wxm-acts .mute{background:#7D8AA8}',
    '.wxm-acts .pin{background:#6C7F9B}.wxm-acts .hide{background:#8A93A6}.wxm-acts .del{background:#E0564F}',
    // 長按的選單與刪除確認
    '.wxm-scrim{position:fixed;inset:0;z-index:2147483000;background:rgba(8,12,22,.38);opacity:0;transition:opacity .22s ease;display:flex;flex-direction:column;justify-content:flex-end;align-items:center}',
    '.wxm-scrim.on{opacity:1}',
    '.wxm-scrim.mid{justify-content:center;padding:0 22px}',
    '.wxm-card{width:100%;max-width:420px;box-sizing:border-box;margin:0 10px calc(10px + env(safe-area-inset-bottom,0px));border-radius:24px;padding:8px;background:rgba(250,251,253,.97);color:#1E2631;box-shadow:0 18px 50px rgba(10,16,30,.3);transform:translateY(16px);transition:transform .3s cubic-bezier(.2,.9,.2,1);font-family:"Noto Sans TC",system-ui,sans-serif}',
    '.wxm-scrim.on .wxm-card{transform:none}',
    '.wxm-scrim.mid .wxm-card{margin:0;padding:20px 20px 14px;transform:scale(.96)}',
    '.wxm-scrim.mid.on .wxm-card{transform:none}',
    '.wxm-hd{display:flex;align-items:center;gap:10px;padding:8px 10px 10px}',
    '.wxm-hd .av{flex:none}',
    '.wxm-hd b{display:block;font-size:15px}',
    '.wxm-hd small{display:block;font-size:12px;opacity:.6;margin-top:1px}',
    '.wxm-op{width:100%;display:flex;align-items:center;gap:12px;padding:13px 14px;border:0;border-radius:14px;background:none;color:inherit;font:500 15px/1.3 inherit;text-align:left;cursor:pointer}',
    '.wxm-op:hover,.wxm-op:focus-visible{background:rgba(120,135,160,.12);outline:none}',
    '.wxm-op svg{width:20px;height:20px;flex:none;fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;opacity:.8}',
    '.wxm-op small{display:block;font-size:12px;opacity:.6;margin-top:1px}',
    '.wxm-op.red{color:#D2443D}.wxm-op.red svg{opacity:1}',
    '.wxm-op.cancel{justify-content:center;margin-top:4px;font-weight:600;background:rgba(120,135,160,.1)}',
    '.wxm-card h3{margin:0 0 8px;font-size:17px;line-height:1.35}',
    '.wxm-card p{margin:0 0 10px;font-size:13.5px;line-height:1.6;opacity:.82}',
    '.wxm-card p strong{color:#D2443D;font-weight:700}',
    '.wxm-chk{display:flex;gap:10px;align-items:flex-start;padding:10px 12px;margin:4px 0 14px;border-radius:12px;background:rgba(120,135,160,.1);font-size:13px;line-height:1.5;cursor:pointer}',
    '.wxm-chk input{flex:none;width:18px;height:18px;margin:1px 0 0;accent-color:#D2443D}',
    '.wxm-chk small{display:block;opacity:.65;font-size:12px}',
    '.wxm-btns{display:flex;gap:10px}',
    '.wxm-btns button{flex:1;height:44px;border:0;border-radius:14px;font:700 15px/1 inherit;cursor:pointer;background:rgba(120,135,160,.16);color:inherit}',
    '.wxm-btns .red{background:#D2443D;color:#fff}',
    '.wxm-btns button:disabled{opacity:.55;cursor:default}',
    '.wxm-dk .wxm-card{background:rgba(28,34,46,.97);color:#E8EDF5;box-shadow:0 18px 50px rgba(0,0,0,.5)}',
    '.wxm-dk .wxm-op.red,.wxm-dk .wxm-card p strong{color:#FF7A72}',
    '@media (prefers-reduced-motion:reduce){.wxm-card,.wxm-snap{transition:none!important}}'
  ].join('');

  var SW = '.wx-row,.wxt-row,.wxt-pin,.lq-row,.cs-row,.wx-hero';   // 可以左滑的列（膠囊、頭像那種橫排的小按鈕只能長按）
  var IC = {
    pin: 'M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6', unpin: 'M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6M4 4l16 16',
    read: 'M4 12.5l5 5L20 6.5', hide: 'M3 12s3.5-6 9-6c2 0 3.7.8 5 1.8M21 12s-3.5 6-9 6c-2 0-3.7-.8-5-1.8M4 4l16 16',
    del: 'M5 7h14M10 11v6M14 11v6M6 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h7a1.5 1.5 0 0 0 1.5-1.5L18 7M9 7V4.5h6V7',
    star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8-5.2-2.8-5.2 2.8 1-5.8-4.3-4.1 5.9-.9z'
  };
  var PINF = 'M9 3h6l-1 5.5 3.2 3V14H6.8v-2.5L10 8.5zM11.2 14h1.6v7h-1.6z';
  function ic(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }

  /** x：wx.js 給的 { inst, W, layer, panes, convs(all), paint(force), esc, avatar, LQ() } */
  function attach(x) {
    var inst = x.inst, W = x.W, esc = x.esc, inbox = x.panes.inbox;
    if (!document.getElementById('wxm-css')) { var st = document.createElement('style'); st.id = 'wxm-css'; st.textContent = CSS; document.head.appendChild(st); }
    function dark() { try { return (localStorage.getItem('warmth.wx.tone') || '') === 'dk'; } catch (e) { return false; } }
    function find(k) { return x.findConversation ? x.findConversation(k) : x.convs(true).find(c=>c.key===k) || null; }
    function repaint() { x.paint(true); }
    function vibe() { try { navigator.vibrate && navigator.vibrate(10); } catch (e) { /* 略過 */ } }

    // 從任何地方打開這段聊天（通訊錄、搜尋、通知）：不再藏著
    var origOpen = inst.openChat;
    if (typeof origOpen === 'function' && !inst.__wxmOpen) {
      inst.__wxmOpen = 1;
      inst.openChat = function (who) {
        var L = inst.__live, c = L && L.convOf && L.convOf[who];
        if (c && window.YWQL) window.YWQL.unread(c.id, false);
        if (c && unhide(c.id)) setTimeout(repaint, 0);
        return origOpen.apply(this, arguments);
      };
    }

    // ---------- 動作 ----------
    function setPin(c, on) {
      var L = inst.__live, conv = L && L.convOf[c.key];
      if (conv) conv.pinned = on;
      repaint();
      return W.api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { pinned: on } }).then(function () {
        W.toast(on ? '已置頂' : '已取消置頂');
      }).catch(function (e) {
        if (conv) conv.pinned = !on; repaint();
        W.toast('沒有改成功：' + (e && e.message ? e.message : '連線失敗'));
      });
    }
    function markRead(c, quiet) {
      if (window.YWQL) window.YWQL.unread(c.id, false);
      var u = Object.assign({}, inst.state.unread); u[c.key] = 0;
      inst.setState({ unread: u });
      setTimeout(repaint, 30);
      return W.api('/api/conversations/' + encodeURIComponent(c.id) + '/read', { body: {} }).then(function () { if (!quiet) W.toast('已標為已讀'); }).catch(function () { /* 下次打開聊天還會再標 */ });
    }
    function doHide(c) {
      hide(c.id);
      if (c.unread) markRead(c, true);   // 藏起來的就不再算未讀，不然主畫面的數字對不上
      repaint();
      W.toast('已封存，聊天都還在。有新訊息，或從通訊錄點進去，就會再出現');
    }
    // 營運備份（最上層 yw-chat-sync.js）：登入後聊天會另外存一份到餘溫伺服器給安全審核與客服，保留天數由營運設定（預設 180 天），使用者這邊刪不到
    function syncOf() { try { return window.top.YWChatSync || null; } catch (e) { return null; } }
    function opsNote() {
      var CS = syncOf(), on = false;
      try { on = !!(CS && (CS.active ? CS.active() : true)); } catch (e) { on = false; }
      return on ? '<p class="wxm-ops" style="margin-top:8px;font-size:12px;opacity:.75">已經送到餘溫伺服器、給安全審核與客服用的聊天備份不會跟著刪除，會依「聊天內容與安全」的說明保留（預設 180 天後自動清除）；還沒送出的部分會一起刪掉。</p>' : '';
    }
    function channelOf(c) { var L = inst.__live, v = L && L.convOf[c.key]; return v && v.settings && v.settings.branchOf ? v : null; }
    // 話題頻道：整條刪掉（主線和其他頻道不動），不會留下一條空的分頁
    function dropChannel(c, forget, check) {
      return W.api('/api/conversations/' + encodeURIComponent(c.id) + '/channel/delete', { body: { forget: !!forget, check: check } }).then(function (r) {
        var CS = syncOf(); if (CS && CS.drop) { try { CS.drop(c.id); } catch (er) { /* 略過 */ } }
        unhide(c.id);
        var L = inst.__live, s = inst.state, root = L.keyOfConv[r.root];
        if (s.view !== 'chat' && s.who === c.key && root) inst.setState({ who: root });
        return L.reload().then(function () {
          setTimeout(repaint, 30);
          W.toast('已刪除「' + c.name + '」' + (r.forgot ? '，也忘掉了 ' + r.forgot + ' 則記憶' : ''));
        });
      });
    }
    function doDelete(c, forget, drop, check) {
      if (drop) return dropChannel(c, forget, check);
      return W.api('/api/conversations/' + encodeURIComponent(c.id) + '/wipe', { body: { forget: !!forget, check: check } }).then(function (r) {
        if (r && r.ok === false) throw new Error(r.error || '刪除失敗');
        var CS = syncOf(); if (CS && CS.drop) { try { CS.drop(c.id); } catch (er) { /* 略過 */ } }   // 還沒送出的營運備份一起丟掉
        hide(c.id);
        var L = inst.__live, conv = L && L.convOf[c.key];
        if (conv && conv.pinned) { conv.pinned = false; W.api('/api/conversations/' + encodeURIComponent(c.id), { method: 'PUT', body: { pinned: false } }).catch(function () {}); }
        var u = Object.assign({}, inst.state.unread); u[c.key] = 0;
        var th = Object.assign({}, inst.state.threads); th[c.key] = [];
        inst.setState({ unread: u, threads: th });
        if (inst.__loadThread) inst.__loadThread(c.key).catch(function () {});
        setTimeout(repaint, 30);
        W.toast('已刪除和 ' + c.name + ' 的聊天' + (r && r.forgot ? '，也忘掉了 ' + r.forgot + ' 則記憶' : ''));
      });
    }

    // ---------- 選單（長按）與刪除確認 ----------
    var modal = null;
    function closeModal() {
      var m = modal; modal = null;
      if (!m) return;
      m.el.classList.remove('on');
      setTimeout(function () { m.el.remove(); }, 230);
      if (m.back && m.back.isConnected) try { m.back.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    }
    function openModal(html, mid, back) {
      closeModal();
      var el = document.createElement('div');
      el.className = 'wxm-scrim' + (mid ? ' mid' : '') + (dark() ? ' wxm-dk' : '');
      el.innerHTML = html;
      document.body.appendChild(el);
      modal = { el: el, back: back };
      // 長按放開時，手指底下剛好是選單：那一下 click 不算（要在選單上重新按下去才算）；鍵盤按的（detail＝0）照常
      var armed = false, downOn = null;
      el.addEventListener('pointerdown', function (e) { armed = true; downOn = e.target; }, true);
      el.addEventListener('click', function (e) {
        if (!armed && e.detail !== 0) { e.stopImmediatePropagation(); e.preventDefault(); return; }
        if (e.target === el && downOn === el) closeModal();
      }, true);
      el.addEventListener('keydown', function (e) { if (e.key === 'Escape') { e.stopPropagation(); closeModal(); } });
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('on'); }); });
      return el;
    }
    function conversationActions(c, back) {
      if (!c || modal) return [];
      const LQ=x.LQ?.(), star=LQ?.on?.() && LQ.starOf ? LQ.starOf(c.key) : null;
      const act=(label,icon,run,opts)=>({label,icon,run,valid:()=>find(c.key)?.id===c.id,...opts});
      const items=[act(c.pinned?'取消置頂':'置頂','↑',()=>setPin(c,!c.pinned))];
      if (c.unread) items.push(act('標為已讀','✓',()=>markRead(c)));
      if (star!==null) items.push(act(star?'拿掉星標':'加星標','☆',()=>{
        W.toast(LQ.toggleStar(c.key)?'加上星標':'拿掉星標'); repaint();
      }));
      if (window.YWQL) items.push(...window.YWQL.actions(c).map(a=>act(a.label,a.icon,a.run,{children:a.children})));
      items.push(act('封存','−',()=>doHide(c)));
      items.push(act('刪除聊天','×',()=>confirmDel(c,back),{danger:true,shortcut:'Delete'}));
      return items;
    }
    let openMenu;
    const menuModule=W.contextMenus?.() || import('./context-menu.js');
    menuModule.then(({registerMenu,openMenuFor})=>{
      openMenu=openMenuFor;
      registerMenu('[data-wx="open"][data-k], [data-wx="q-open"][data-k]',row=>{
        if (!inbox.contains(row) || g?.mode) return [];
        end(); closeSwipe(true);
        return conversationActions(find(row.dataset.k),row);
      });
    }).catch(()=>W.toast('選單載入失敗，請重新整理'));
    function menu(c) {
      const back=Array.from(inbox.querySelectorAll('[data-k]')).find(el=>el.dataset.k===c.key) || inbox;
      if (!openMenu) {
        W.contextMenus?.(true);
        W.toast(navigator.onLine===false ? '暫時離線，連線後可再開啟選單' : '選單準備中，請稍後再試');
        return;
      }
      openMenu(back,()=>conversationActions(c,back));
    }
    function confirmDel(c, back) {
      var room = channelOf(c);
      var el = openModal('<div class="wxm-card" role="alertdialog" aria-modal="true" aria-labelledby="wxm-dh" aria-describedby="wxm-dp">' +
        '<h3 id="wxm-dh">' + (room ? '刪除「' + esc(c.name) + '」？' : '刪除和 ' + esc(c.name) + ' 的聊天？') + '</h3>' +
        '<p id="wxm-dp">這段對話的 ' + (c.count || '所有') + (c.count ? ' 則' : '') + '訊息會全部清掉，<strong>刪了不能復原</strong>。<br>' + (room ? '這條頻道會一起收掉，主線和其他頻道不受影響。' : esc(c.name) + ' 這個角色不會被刪，之後從通訊錄點 TA 就能重新開始聊。') + '</p>' + opsNote() +
        '<label class="wxm-chk"><input type="checkbox" id="wxm-fg"><span>也讓 TA 忘掉從這段對話記住的事<small>不勾的話，「記憶」裡 TA 記得的事會留著</small></span></label>' +
        '<div class="wxm-btns"><button type="button" data-d="x">取消</button><button type="button" class="red" data-d="ok">刪除</button></div></div>', true, back);
      var ok = el.querySelector('[data-d="ok"]'), check;
      ok.disabled = true; ok.textContent = '核對中…';
      W.api('/api/conversations/' + encodeURIComponent(c.id) + '/removal' + (room ? '?drop=1' : '')).then(function (r) {
        if (!modal || modal.el !== el) return;
        var cv = inst.__live && inst.__live.convOf[c.key];
        if (!r || !r.check || r.id !== c.id || r.branch !== !!room || !cv || cv.id !== c.id ||
            (cv.title && r.title !== cv.title) || (r.actor && r.actor !== cv.members[0])) throw Error('聊天已變動，請重新開啟。');
        check = r.check; ok.disabled = false; ok.textContent = '刪除';
      }).catch(function (er) {
        if (modal && modal.el === el) { closeModal(); W.toast('請重新確認：' + er.message); }
      });
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-d]'); if (!b || b.disabled || !modal || modal.el !== el) return;
        if (b.getAttribute('data-d') === 'x') { closeModal(); return; }
        var fg = el.querySelector('#wxm-fg'), btns = el.querySelectorAll('.wxm-btns button');
        Array.prototype.forEach.call(btns, function (x2) { x2.disabled = true; });
        b.textContent = '刪除中…';
        function done() { if (modal && modal.el === el) closeModal(); }
        doDelete(c, fg && fg.checked, !!room, check).then(done, function (er) {
          done();
          W.toast('沒有刪掉：' + (er && er.message ? er.message : '連線失敗'));
        });
      });
      setTimeout(function () { var cx = el.querySelector('[data-d="x"]'); if (cx) try { cx.focus({ preventScroll: true }); } catch (er) { /* 略過 */ } }, 60);
    }

    // ---------- 左滑露出的按鈕 ----------
    var acts = null, ACT_W = 204, SL = { pin: 1, mute: 1, archive: 1, read: 1, del: 1 };
    function stripKeys() { var l = window.YWQuick ? window.YWQuick.cfg().ges.swipeL : null; l = (Array.isArray(l) ? l : ['pin', 'archive']).filter(function (k) { return SL[k] && (k !== 'mute' && k !== 'read' || window.YWQL); }).slice(0, 3); ACT_W = Math.max(1, l.length) * 68; return l; }
    function resetRow(row, instant) {
      row.classList.remove('wxm-moving');
      if (instant) row.classList.remove('wxm-snap');
      else {
        row.classList.add('wxm-snap');
        setTimeout(()=>row.classList.remove('wxm-snap'),300);
      }
      row.style.transform='';
    }
    function closeSwipe(instant) {
      const a=acts;
      if (!a) return;
      acts=null;
      resetRow(a.row,instant);
      a.tray.remove();
      resumePaint();
    }
    function stripFor(c) {
      var el = document.createElement('div');
      el.className = 'wxm-acts'; el.setAttribute('role', 'group'); el.setAttribute('aria-label', '和 ' + c.name + ' 的聊天');
      // 露出哪幾顆可以在快捷中心的「手勢」改；預設置頂、免打擾、封存（刪除在長按選單，免得滑過頭按到）
      var B = { pin: ['pin', c.pinned ? 'unpin' : 'pin', c.pinned ? IC.unpin : IC.pin, c.pinned ? '取消置頂' : '置頂'], archive: ['hide', 'hide', IC.hide, '封存'], del: ['del', 'del', IC.del, '刪除'] };
      if (window.YWQL) { var mu = window.YWQL.muted(c); B.mute = ['mute', 'mute', window.YWQuick.P.mute, mu ? '收通知' : '免打擾']; B.read = ['mute', 'read', IC.read, c.unread ? '已讀' : '未讀']; }
      el.innerHTML = stripKeys().filter(function (k) { return B[k]; }).map(function (k) { var b = B[k]; return '<button type="button" class="' + b[0] + '" data-s="' + b[1] + '">' + ic(b[2]) + b[3] + '</button>'; }).join('');
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-s]'); if (!b) return;
        if (g?.mode || !acts || el!==acts.el) return;
        if (!sameRoom(acts)) { closeSwipe(true); return; }
        const c=currentRoom(acts), row=acts.row;
        if (!c) { closeSwipe(true); return; }
        var s = b.getAttribute('data-s');
        closeSwipe();
        if (s === 'del') confirmDel(c, row);
        else if (s === 'hide') doHide(c);
        else if (s === 'mute') window.YWQL.mute(c);
        else if (s === 'read') toggleRead(c);
        else setPin(c, s === 'pin');
      });
      return el;
    }
    function toggleRead(c) { if (c.unread) markRead(c); else { window.YWQL.unread(c.id, true); W.toast('標成未讀了'); } setTimeout(repaint, 30); }
    // 右滑：露出一個圓，滑過頭放開就生效
    function hintFor(c) {
      var el = document.createElement('div'), pin = window.YWQuick.cfg().ges.swipeR === 'pin';
      el.className = 'wxm-rh'; el.innerHTML = ic(pin ? IC.pin : IC.read) + '<span>' + (pin ? c.pinned ? '取消置頂' : '置頂' : c.unread ? '已讀' : '未讀') + '</span>';
      return el;
    }
    function bounds(row) {
      const rect=row.getBoundingClientRect(), parent=row.parentElement.getBoundingClientRect();
      return {top:rect.top,height:rect.height,left:rect.left,right:Math.min(rect.right,parent.width ? parent.right : rect.right)};
    }
    // Changes to another room can redraw this one. Never leave an active
    // button over a different conversation or apply a newly inverted action.
    function currentRoom(a) {
      if (W.isCurrentProfile?.()===false || inst.state.view==='chat' || inbox.inert) return null;
      const c=find(a.k);
      return c && !c.remote && c.id===a.c.id && c.name===a.c.name &&
        c.pinned===a.c.pinned && !!c.unread===!!a.c.unread &&
        !!window.YWQL?.muted(c)===a.muted ? c : null;
    }
    function syncTray() {
      const a=acts;
      if (!a || g?.mode) return;
      if (a.row.isConnected) {
        if (a.slot!==a.row.closest('.wf-slot')?.rowIndex) closeSwipe(true);
        return;
      }
      const c=currentRoom(a);
      if (!c) { closeSwipe(true); return; }
      const row=[...inbox.querySelectorAll(SW)].find(r=>
        r.dataset.k===a.k && r.dataset.wx===a.row.dataset.wx && r.closest('.wf-slot')?.rowIndex===a.slot);
      if (!row) { closeSwipe(true); return; }
      const rect=bounds(row);
      if (rect.height<1 || Object.keys(rect).some(k=>Math.abs(rect[k]-a.rect[k])>3)) {
        closeSwipe(true);
        return;
      }
      a.row=row;
      a.c=c;
      drawSlide(a);
    }
    // Measure the action tray once, while the row is still at rest.
    // Its clip stays fixed. Only two transforms follow the pointer.
    function mountTray(cur, c) {
      const left=cur.mode==='swipe', row=cur.row;
      const el=left ? stripFor(c) : hintFor(c);
      const tray=document.createElement('div');
      tray.className='wxm-tray';
      const rect=cur.rect=bounds(row), end=rect.right;
      cur.muted=!!window.YWQL?.muted(c);
      cur.slot=row.closest('.wf-slot')?.rowIndex;
      const width=Math.min(left ? ACT_W : 94,Math.max(0,end-rect.left));
      Object.assign(tray.style,{height:rect.height+'px',width:width+'px',top:rect.top+'px',
        left:(left ? end-width : rect.left)+'px'});
      el.style.transform='translateX('+(left ? '100%' : '-100%')+')';
      tray.appendChild(el);
      document.body.appendChild(tray);
      cur.c=c;
      cur.width=width;
      cur.tray=tray;
      cur.el=el;
      if (left) acts=cur;
    }
    function sameRoom(cur) {
      return cur.row.isConnected && !inbox.inert && W.isCurrentProfile?.()!==false &&
        inst.state.view!=='chat' && inst.__live?.convOf[cur.k]?.id===cur.c.id;
    }
    // A late inbox paint must not replace the captured row. Coalesce
    // requests only for the current gesture. The badge still updates.
    let deferred=false, repaintFrame=0;
    function holdPaint(body,changed) {
      const cur=g?.mode ? g : acts;
      if (!cur || !body.contains(cur.row)) return false;
      if (!sameRoom(cur) || (!g?.mode && !currentRoom(cur))) { cancelSwipe(); return false; }
      // After release, allow new content immediately. An identical forced
      // refresh (badges, photos, theme) can wait until the tray closes.
      if (!g?.mode && (changed || body.querySelector('.wf-window'))) { deferred=false; return false; }
      deferred=true;
      return true;
    }
    function resumePaint() {
      if (deferred && !repaintFrame) repaintFrame=requestAnimationFrame(()=>{
        repaintFrame=0;
        if (!deferred || g?.mode) return;
        deferred=false;
        repaint();
      });
    }
    function drawSlide(cur) {
      cur.frame=0;
      const left=cur.mode==='swipe';
      const offset=left ? Math.max(0,cur.width+cur.dx) : Math.min(0,cur.dx-cur.width);
      cur.row.style.transform='translateX('+cur.dx+'px)';
      cur.el.style.transform='translateX('+offset+'px)';
      if (!left) cur.el.classList.toggle('on',cur.dx>66);
    }

    var g=null, swallow=false;
    function rowOf(t) {
      const row=t?.closest?.('[data-wx="open"][data-k], [data-wx="q-open"][data-k]');
      return row && inbox.contains(row) ? row : null;
    }
    function end() {
      const cur=g;
      g=null;
      if (cur?.frame) cancelAnimationFrame(cur.frame);
      resumePaint();
    }
    inbox.addEventListener('pointerdown',function(e){
      if (e.isPrimary===false) { cancelSwipe(); return; }
      if (e.button>0) return;
      if (g) cancelSwipe();
      swallow=false;
      if (acts) { closeSwipe(); swallow=true; return; }
      const row=rowOf(e.target);
      if (!row?.matches(SW)) return;
      g={row,k:row.dataset.k,x:e.clientX,y:e.clientY,id:e.pointerId,mode:'',dx:0,frame:0};
    },true);
    inbox.addEventListener('pointermove',function(e){
      if (!g || e.pointerId!==g.id) return;
      const dx=e.clientX-g.x, dy=e.clientY-g.y;
      if (!g.mode) {
        if (!g.row.isConnected || (Math.abs(dy)>9 && Math.abs(dy)>=Math.abs(dx))) { end(); return; }
        const left=dx< -10 && -dx>Math.abs(dy)*1.3;
        const right=dx>12 && dx>Math.abs(dy)*1.5 && g.x>28 && window.YWQL && window.YWQuick.cfg().ges.swipeR!=='off';
        if (!left && !right) return;
        const c=find(g.k);
        if (!c || c.remote || W.isCurrentProfile?.()===false) { end(); return; }
        g.mode=left?'swipe':'right';
        mountTray(g,c);
        g.row.classList.remove('wxm-snap');
        g.row.classList.add('wxm-moving');
        try { g.row.setPointerCapture(e.pointerId); } catch { /* older WebViews */ }
      }
      if (g.mode==='right') g.dx=Math.max(0,dx>84?84+Math.pow(dx-84,.7):dx);
      else g.dx=dx< -g.width ? -g.width-Math.pow(-g.width-dx,.7) : Math.min(0,dx);
      if (!g.frame) {
        const cur=g;
        g.frame=requestAnimationFrame(()=>drawSlide(cur));
      }
      e.preventDefault();
    },true);
    function up(e) {
      const cur=g;
      if (!cur || e.pointerId!==cur.id) return;
      end();
      if (!cur.mode) return;
      swallow=true;
      const commit=e.type==='pointerup' && sameRoom(cur) && currentRoom(cur);
      if (cur.mode==='right') {
        cur.tray.remove();
        resetRow(cur.row,!commit);
        if (commit && cur.dx>66) {
          vibe();
          if (window.YWQuick.cfg().ges.swipeR==='pin') setPin(commit,!commit.pinned);
          else toggleRead(commit);
        }
      } else if (commit && acts===cur && cur.dx< -cur.width*.38) {
        cur.row.classList.remove('wxm-moving');
        cur.row.classList.add('wxm-snap');
        cur.el.classList.add('wxm-snap');
        cur.dx=-cur.width;
        drawSlide(cur);
        cur.el.querySelector('button')?.focus({preventScroll:true});
      } else closeSwipe(!commit);
      if (!commit) try { cur.row.releasePointerCapture(cur.id); } catch {}
    }
    function cancelSwipe(){
      if (g) up({pointerId:g.id,type:'pointercancel'});
      closeSwipe(true);
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) inbox.addEventListener(type,up,true);
    for (const type of ['blur','resize','pagehide','wos:park','wos:cover','wos:discard']) window.addEventListener(type,cancelSwipe);
    document.addEventListener('visibilitychange',()=>{ if (document.hidden) cancelSwipe(); });
    document.addEventListener('keydown',e=>{
      if (e.key!=='Escape' || !acts) return;
      const row=acts.row;
      cancelSwipe();
      row.focus({preventScroll:true});
      e.preventDefault();
    });
    // 長按、滑完放開後的那一下 click 不要打開聊天
    inbox.addEventListener('click', function (e) { if (swallow) { e.stopPropagation(); e.preventDefault(); } swallow = false; }, true);
    // 右鍵、長按及 Shift+F10 共用註冊服務。保留原本的左滑和 Delete 確認。
    inbox.addEventListener('keydown', function (e) {
      var row = rowOf(e.target); if (!row) return;
      var c = find(row.getAttribute('data-k')); if (!c) return;
      if (e.key === 'Delete') { e.preventDefault(); confirmDel(c, row); }
    });
    // 捲動、換分頁、重畫：收起左滑
    inbox.addEventListener('scroll', e=>{ if ((acts||g)?.row && e.target.contains((acts||g).row)) cancelSwipe(); }, true);
    document.addEventListener('pointerdown', function (e) { if (acts && !inbox.contains(e.target) && !(e.target.closest && e.target.closest('.wxm-acts'))) closeSwipe(); }, true);

    // ---------- 標記：可以左滑的列、置頂的小圖示（每次重畫後補上） ----------
    var decT = 0;
    function decorate() {
      decT = 0;
      if (g && !g.row.isConnected) cancelSwipe();
      if (acts && !acts.row.isConnected) closeSwipe(true);
      var live=inst.__live?.convOf;
      Array.prototype.forEach.call(inbox.querySelectorAll('[data-wx="open"][data-k]'), function (r) {
        if (r.matches(SW)) { r.classList.add('wxm-sw'); r.setAttribute('aria-description', '長按有完整選單；往左滑置頂、免打擾、封存，往右滑標成已讀或未讀'); }
        var has = r.querySelector(':scope > .wxm-pinm'), want = !!live?.[r.getAttribute('data-k')]?.pinned && r.matches(SW);
        if (want && !has) {
          if (getComputedStyle(r).position === 'static') r.style.position = 'relative';
          r.insertAdjacentHTML('beforeend', '<i class="wxm-pinm" aria-label="已置頂">' + '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + PINF + '"/></svg></i>');
        } else if (!want && has) has.remove();
      });
    }
    function syncRows(){syncTray();if(!decT)decT=requestAnimationFrame(decorate);}
    try { new MutationObserver(syncRows).observe(inbox, { childList: true, subtree: true }); } catch (e) { /* 略過 */ }
    decorate();
    window.addEventListener('storage', function (e) { if (e.key === HK) repaint(); });

    window.WXM.kit = { holdPaint, cancelSwipe, syncRows: syncRows, setPin: setPin, markRead: markRead, doHide: doHide, find: find, repaint: repaint, inbox: inbox, layer: x.layer, convs: x.convs, closeSwipe: closeSwipe, actions: conversationActions };
    if (window.YWQL) window.YWQL.attach(); else document.addEventListener('yq:ready', function () { setTimeout(function () { if (window.YWQL) window.YWQL.attach(); }, 0); });
    return { menu: function (k) { var c = find(k); if (c) menu(c); }, confirmDel: function (k) { var c = find(k); if (c) confirmDel(c); }, closeSwipe: closeSwipe };
  }

  window.WXM = { v: 1, arrange: arrange, pinFirst: pinFirst, attach: attach, hide: hide, unhide: unhide, isHidden: isHidden, hiddenIds: hiddenIds, KEY: HK };
})();
