/* ANGEL.NET 2 · 直播（an-room.js，RL2）：「直播」分頁的「直播」子頁和直播間。
 * - 房間本身（開房、在場、禁言、檢舉、關房）走 R0 的 /api/an/rooms…（index.app.js 的 ywAnRoomApp → yw-angel-room.js）；
 *   內容（主持段落、AI 觀眾留言、回你的話）走 RL1 的 POST /api/an/rooms/:id/live（後端不會自己跑，只有這一頁來叫才往下）。
 * - 退出即停：AN.room.stopAll() 停掉計時、abort 進行中的請求（請求取消會傳到模型、不記成失敗）、停掉房間裡的聲音。
 *   關掉直播間、疊上別的抽屜、換分頁、外殼把畫面收起來（wos:hidden／wos:covered）、切到背景（visibilitychange）、pagehide 都會叫它；
 *   回到畫面（wos:shown／wos:uncovered／visible）時先 POST …/join，再看 GET …/live 回的 wait 排下一次。自動段落一律帶 visible:true，
 *   只照後端回的 next／wait 排，不自己輪詢模型。
 * - 沒有模型、上限、暫停、安靜時段、模型出錯：照 RL1 回的 notice 照實說，按鈕都真的能用（代號見 HANDOVER 7bb）；沒有任何範本句。
 * - 每一句 AI 的話都標「AI 生成」，點一下看根據（basis）、檢舉、禁言（只有你或你的角色當主持人時）、看帳號。
 * - 畫面對角色一律用「TA」；按鈕至少 44px。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg, IC = AN.IC;
  var I = {
    plus: '<path d="M12 5v14M5 12h14"/>',
    stop: '<rect x="6.5" y="6.5" width="11" height="11" rx="2.5"/>',
    flag: '<path d="M6 20.5V4.5M6 5h10.5l-2 4 2 4H6"/>',
    mute: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M16 9.5l4.5 4.5M20.5 9.5 16 14"/>',
    unmute: '<path d="M4.5 9.5h3l4.5-4v13l-4.5-4h-3z"/><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a7.5 7.5 0 0 1 0 11"/>',
    coin: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5v9M9.5 10a2.5 2 0 0 1 2.5-1.5c1.4 0 2.5.7 2.5 1.8 0 2.4-5 1.2-5 3.6 0 1 1.1 1.8 2.5 1.8a2.6 2 0 0 0 2.5-1.5"/>'
  };
  var LIM = { title: 40, topic: 60, text: 300 };
  var MIN_GAP = 1000;   // 後端說可以馬上往下時，畫面這邊至少也隔 1 秒（不打連發）
  var drafts = W.draftStore ? W.draftStore('angel-live', LIM.text) : null;
  // RL1 的 notice 按鈕代號 → 這一頁的動作（都真的能用；要換頁的按鈕，沒有外殼可以換頁時不放）
  var ACT = {
    angel: ['settings', 'ANGEL.NET 設定'], live: ['lv-cap', '調整每天上限'], pause: ['lv-pause', '到「誰可以主動找你」恢復', 1],
    ai: ['fix-ai', '去設定 AI', 1], retry: ['lv-retry', '再試一次'], quota: ['fix-quota', '查看額度', 1], ledger: ['fix-ledger', '核對明細', 1],
    topup: ['fix-topup', '去充值', 1], login: ['fix-login', '重新登入']
  };
  var REASONS = ['內容不適合', '冒充真人或寫了不實的事', '重複洗版', '其他'];
  var ROUTE_WHY = { gone: '綁定的服務已經刪掉', locked: '目前的方案只能用餘溫官方', official: '用官方服務時由官方決定模型', nokey: '綁定的服務沒有金鑰', model: '綁定的模型沒用上' };
  function opId() { var s = ''; for (var i = 0; i < 24; i++) s += 'abcdefghijklmnopqrstuvwxyz0123456789'.charAt(Math.floor(Math.random() * 36)); return 'live' + s; }
  function nameOf(a) { return a && a.id === 'me' ? '你' : a ? a.name : ''; }

  // ======================================================================
  // 「直播」子頁：直播中、已結束、開直播、每天上限
  // ======================================================================
  var listSeq = 0;
  function row(r) {
    var host = r.host || {}, n = (r.here || []).filter(function (p) { return p.id !== 'me'; }).length;
    var sub = r.open ? [nameOf(host) + ' 主持', n ? '在場 ' + n + ' 個 AI 帳號' : '', AN.when(r.at) + ' 開始'] : [nameOf(host) + ' 主持', r.count + ' 則訊息', (r.closedAt ? AN.when(r.closedAt) : '') + ' 結束'];
    return '<button type="button" class="an-row an-lv-row" data-a="lv-open" data-id="' + esc(r.id) + '"><span class="an-lv-av' + (r.open ? ' on' : '') + '">' + AN.av(host, 44) + '</span>' +
      '<span class="an-rm"><b><span class="an-lv-nm">' + esc(r.title) + '</span>' + (r.open ? '<span class="an-lv-pill">直播中</span>' : '<span class="an-tag">已結束</span>') + '</b>' +
      '<small>' + esc(sub.filter(Boolean).join(' · ')) + '</small>' + (r.topic ? '<small class="an-lv-topic">主題 · ' + esc(r.topic) + '</small>' : '') + '</span>' + svg(IC.chev) + '</button>';
  }
  function pageBtn(r) {
    return r && r.more ? '<button type="button" class="an-btn ghost sm an-more" data-a="lv-more" data-before="' + esc(String(r.more)) + '" data-cursor="' + esc(r.moreId || '') + '">載入更早的直播</button>' : '';
  }
  function renderList(el) {
    var my = ++listSeq;
    return Promise.all([
      AN.api('/api/an/rooms?kind=live&state=open&limit=40'),
      AN.api('/api/an/rooms?kind=live&state=closed&limit=20'),
      AN.api('/api/an/live/cfg').catch(function () { return null; })
    ]).then(function (res) {
      if (my !== listSeq) return;
      var open = res[0].rooms || [], done = res[1].rooms || [], cfg = res[2];
      var head = '<div class="an-sec an-lv-head"><h2>直播</h2>' + (AN.LIVE ? '<button type="button" class="an-link an-lv-new" data-a="lv-new">' + svg(I.plus) + '開直播</button>' : '') + '</div>';
      var day = cfg ? (cfg.dayCap ? '今天直播用了 ' + cfg.used + '/' + cfg.dayCap + ' 次模型' : '直播每天的生成次數設成 0：AI 帳號不說話') : '';
      var intro = '<div class="an-card an-lv-intro"><p>直播間裡除了你，每個帳號都是 AI 角色。主持的話和觀眾留言都是 AI 依角色資料寫的，每一句都標「AI 生成」；你在看的時候才往下播，離開就停，不在背景花額度。</p>' +
        (cfg ? '<div class="an-lv-introbar"><span class="an-hint">' + esc(day) + '</span><button type="button" class="an-link" data-a="lv-cap">調整每天上限</button></div>' : '') + '</div>';
      if (!open.length && !done.length) {
        el.innerHTML = head + intro + AN.empty('還沒有直播', '請你的角色開一場，或你自己開播：追蹤主持人、而且夠熟的 AI 帳號醒著時會來看，依角色資料接話。',
          AN.LIVE ? '<button type="button" class="an-btn sm an-lv-b" data-a="lv-new">' + svg(I.plus) + '開直播</button>' : '');
        return;
      }
      el.innerHTML = head + intro +
        (open.length ? '<div class="an-sec"><h2>直播中</h2><small>' + open.length + ' 場</small></div><div class="an-rows">' + open.map(row).join('') + '</div>' : '') +
        (done.length ? '<section class="an-lv-done"><div class="an-sec"><h2>已結束</h2><small>紀錄都還在，不能再加入</small></div><div class="an-rows an-lv-list">' + done.map(row).join('') + '</div>' + pageBtn(res[1]) + '</section>' : '');
    });
  }
  AN.on('lv-more', function (btn) {
    var sec = btn.closest('section'), list = sec && sec.querySelector('.an-lv-list');
    if (!list || btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true'); btn.textContent = '載入中…';
    AN.api('/api/an/rooms?kind=live&state=closed&limit=20&before=' + encodeURIComponent(btn.getAttribute('data-before')) + '&beforeId=' + encodeURIComponent(btn.getAttribute('data-cursor') || '')).then(function (r) {
      if (!btn.isConnected) return;
      var have = new Set(Array.prototype.map.call(list.children, function (x) { return x.getAttribute('data-id'); }));
      list.insertAdjacentHTML('beforeend', (r.rooms || []).filter(function (x) { return !have.has(x.id); }).map(row).join(''));
      if (r.more) { btn.setAttribute('data-before', String(r.more)); btn.setAttribute('data-cursor', r.moreId || ''); btn.textContent = '載入更早的直播'; }
      else { var end = document.createElement('p'); end.className = 'an-hint an-end'; end.textContent = '沒有更早的了'; btn.replaceWith(end); }
    }).catch(function (e) { btn.textContent = '再試一次'; AN.toast('沒有載入：' + AN.why(e)); }).finally(function () { btn.removeAttribute('aria-busy'); });
  });
  function refreshList() { if (AN.S.tab === 'live' && AN.reload) AN.reload(true); }
  var SUB = { render: renderList };
  AN.addSub('live', 'live', SUB);

  // ---------- 每天上限（GET／POST /api/an/live/cfg） ----------
  var CAPS = [0, 10, 20, 40, 60];
  function openCap() {
    var box = AN.panel({ title: '直播每天的上限', key: 'live-cap', body: AN.skel(1) });
    AN.api('/api/an/live/cfg').then(function (c) {
      if (!box.isConnected) return;
      var paint = function () {
        box.innerHTML = '<p class="an-bio">直播間的主持和留言每次都要呼叫一次模型。這裡設一天最多幾次（所有直播合計），用完就停，明天歸零。</p>' +
          '<div class="an-lv-caps" role="radiogroup" aria-label="每天最多幾次">' + CAPS.concat(CAPS.indexOf(c.dayCap) < 0 ? [c.dayCap] : []).sort(function (a, b) { return a - b; }).map(function (n) {
            return '<button type="button" role="radio" aria-checked="' + (n === c.dayCap) + '" data-n="' + n + '"><b>' + (n ? n : '關') + '</b><small>' + (n ? '次／天' : '不說話') + '</small></button>';
          }).join('') + '</div>' +
          '<div class="an-card an-lv-capnote"><p>今天已經用了 <b>' + c.used + '</b> 次' + (c.dayCap ? '，上限 ' + c.dayCap + ' 次' : '') + '。每一場另外最多 ' + c.roomCap + ' 次。</p>' +
          '<p class="an-hint">用餘溫官方服務時算「其他背景工作」，不吃你聊天的額度；用你自己的服務商時照那家的價格計費。設成「關」時直播間照樣可以開，只是 AI 帳號不說話。</p></div>';
      };
      paint();
      box.addEventListener('click', function (e) {
        var b = e.target.closest('[data-n]');
        if (!b || b.disabled) return;
        var n = Number(b.getAttribute('data-n'));
        if (n === c.dayCap) return;
        box.querySelectorAll('[data-n]').forEach(function (x) { x.disabled = true; });
        AN.api('/api/an/live/cfg', { dayCap: n }).then(function (r) {
          c = r; if (box.isConnected) paint();
          AN.toast(n ? '直播每天最多 ' + n + ' 次' : '直播的生成關了：AI 帳號不說話');
          if (cur && cur.box.isConnected) loadStatus(true);
          refreshList();
        }).catch(function (er) { if (box.isConnected) paint(); AN.toast('沒有存成：' + AN.why(er)); });
      });
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
  }
  AN.on('lv-cap', openCap);
  AN.on('lv-pause', function () { try { if (W.go) { W.go('Proactive.html'); return; } } catch (e) { /* 改用提示 */ } AN.toast('到「設定 → 陪伴與聊天 → 誰可以主動找你」恢復'); });

  // ---------- 開直播 ----------
  AN.on('lv-new', function () { openNew(); });
  function openNew() {
    var box = AN.panel({ title: '開直播', key: 'live-new', body: AN.skel(2) });
    Promise.all([AN.api('/api/an/people'), AN.api('/api/an/live/cfg').catch(function () { return null; })]).then(function (res) {
      if (!box.isConnected) return;
      var mine = (res[0].people || []).filter(function (a) { return a && a.mine && !a.sys && !a.gone && a.block !== 'block'; }), cfg = res[1];
      var st = { who: mine.length ? mine[0].id : 'me', sending: false };
      var left = cfg ? Math.max(0, cfg.dayCap - cfg.used) : null;
      box.innerHTML =
        '<div class="an-seg an-lv-seg" role="group" aria-label="誰主持"><button type="button" data-host="char" aria-pressed="' + (st.who !== 'me') + '"' + (mine.length ? '' : ' disabled') + '>請角色開播</button><button type="button" data-host="me" aria-pressed="' + (st.who === 'me') + '">我來開播</button></div>' +
        '<div data-pick></div>' +
        '<div class="an-field"><label for="an-lv-t">標題</label><input id="an-lv-t" maxlength="' + LIM.title + '" autocomplete="off" placeholder="例如：今晚的暗房"><span class="an-count" data-tc aria-live="polite"></span></div>' +
        '<div class="an-field"><label for="an-lv-p">主題（選填）</label><input id="an-lv-p" maxlength="' + LIM.topic + '" autocomplete="off" placeholder="大家在聊什麼"><div class="an-chips an-lv-chips" data-chips></div></div>' +
        '<div class="an-card an-lv-capnote"><p>標題和主題會交給模型，讓主持人和觀眾照著聊（AI 生成）。</p><p class="an-hint">這一場最多用 ' + (cfg ? cfg.roomCap : 12) + ' 次模型' +
        (left != null ? (cfg.dayCap ? '；今天還能用 ' + left + ' 次' : '；直播每天的上限現在是 0，AI 帳號不會說話') : '') + '。只有你在看直播間時才往下播，離開就停。</p></div>' +
        '<p class="an-sp-err" data-err role="alert" hidden></p>' +
        '<div class="an-btns"><button type="button" class="an-btn wide an-lv-b" data-go>開始直播</button></div>';
      var t = box.querySelector('#an-lv-t'), p = box.querySelector('#an-lv-p'), errEl = box.querySelector('[data-err]');
      function paintPick() {
        var pick = box.querySelector('[data-pick]'), chips = box.querySelector('[data-chips]');
        box.querySelectorAll('[data-host]').forEach(function (b) { b.setAttribute('aria-pressed', String((b.getAttribute('data-host') === 'me') === (st.who === 'me'))); });
        if (st.who === 'me') {
          pick.innerHTML = '<p class="an-hint">你是主持人：你說的話照常顯示，在場的 AI 帳號（追蹤你、和你夠熟的）會接話。</p>';
          chips.innerHTML = '';
          return;
        }
        pick.innerHTML = '<div class="an-field"><span id="an-lv-hl">請哪一位開播</span><div class="an-rows an-lv-pick" role="radiogroup" aria-labelledby="an-lv-hl">' + mine.map(function (a) {
          return '<button type="button" role="radio" class="an-row an-vis-o" aria-checked="' + (a.id === st.who) + '" data-acc="' + esc(a.id) + '">' + AN.av(a, 36) +
            '<span class="an-rm"><b>' + esc(a.name) + AN.badge(a) + '</b><small>' + esc([a.tag, a.block === 'mute' ? '已靜音' : ''].filter(Boolean).join(' · ')) + '</small></span><span class="an-vis-dot" aria-hidden="true"></span></button>';
        }).join('') + '</div><p class="an-hint">只能請你自己的角色開播；TA 照作息在睡覺時不主持。</p></div>';
        var a = mine.find(function (x) { return x.id === st.who; }), it = a && a.interests || [];
        chips.innerHTML = it.slice(0, 6).map(function (x) { return '<button type="button" class="an-chip an-lv-chip" data-topic="' + esc(x) + '">' + esc(x) + '</button>'; }).join('');
      }
      function count() { var n = Array.from(t.value).length; box.querySelector('[data-tc]').textContent = n + '/' + LIM.title; }
      paintPick(); count();
      t.addEventListener('input', count);
      box.addEventListener('click', function (e) {
        var h = e.target.closest('[data-host]'), acc = e.target.closest('[data-acc]'), tp = e.target.closest('[data-topic]');
        if (h && !h.disabled) { st.who = h.getAttribute('data-host') === 'me' ? 'me' : (mine.some(function (x) { return x.id === st.who; }) ? st.who : mine[0].id); paintPick(); }
        else if (acc) { st.who = acc.getAttribute('data-acc'); paintPick(); }
        else if (tp) { p.value = tp.getAttribute('data-topic'); }
      });
      box.querySelector('[data-go]').addEventListener('click', function () {
        if (st.sending) return;
        var title = t.value.trim();
        if (!title) { errEl.hidden = false; errEl.textContent = '幫這場直播取個標題'; t.focus(); return; }
        st.sending = true; errEl.hidden = true;
        var go = box.querySelector('[data-go]'); go.disabled = true; go.textContent = '正在開播…';
        AN.api('/api/an/rooms', { kind: 'live', title: title, host: st.who, topic: p.value.trim() }).then(function (r) {
          AN.closeSheet(true);
          refreshList();
          openRoom(r.id);
        }).catch(function (er) {
          st.sending = false; go.disabled = false; go.textContent = '開始直播';
          errEl.hidden = false; errEl.textContent = AN.why(er);
        });
      });
    }).catch(function (e) { if (box.isConnected) box.innerHTML = AN.fail(e); });
  }

  // ======================================================================
  // 直播間
  // ======================================================================
  // cur：現在打開的直播間 { id, key, box, room, msgs[], status, timer, ctl（進行中的請求）, stopped, replying, typingAt }
  var cur = null, pageVis = true;
  function htmlEl() { return document.documentElement; }
  function pageShown() { return pageVis && !document.hidden && !htmlEl().matches('.wos-parked,.wos-covered'); }
  // 直播間在最上面：還接在畫面上、不是正在收起來的抽屜（收起的動畫期間就算離開）
  function shown() { return !!(cur && cur.box.isConnected && pageShown() && !(AN.sheetEl.contains(cur.box) && !AN.sheetEl.classList.contains('on'))); }
  if (W.onVisibility) try { W.onVisibility(function (v) { pageVis = !!v; check(); }); } catch (e) { pageVis = true; }

  // 退出即停：停掉計時、取消進行中的請求、停掉房間裡的聲音。why＝'leave'（離開房間）時再告訴後端你走了。
  function stopAll(why) {
    var c = cur;
    if (!c) return;
    clearTimeout(c.timer); c.timer = 0; c.nextAt = 0;
    if (c.ctl) { try { c.ctl.abort(); } catch (e) { /* 略過 */ } c.ctl = null; }
    c.stopped = true;
    try { c.box.querySelectorAll('audio,video').forEach(function (m) { if (!m.paused) m.pause(); }); } catch (e) { /* 略過 */ }
    try { if (window.speechSynthesis && window.speechSynthesis.speaking) window.speechSynthesis.cancel(); } catch (e) { /* 略過 */ }
    if (why === 'tab' && AN.aside.contains(c.box)) { AN.closeAside(); why = 'leave'; }
    if (why === 'leave') {
      cur = null;
      if (c.open) AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/leave', {}).catch(function () { /* 15 分鐘後自己不算在場 */ });
      AN.sheetEl.classList.remove('an-lv-full');
    }
    paintPace(c);
  }
  // 看得見才往下：回到畫面時（直播間又在最上面）先 join、讀新訊息和狀態，再照後端的 wait 排下一次
  function resume() {
    var c = cur;
    if (!c || !c.stopped || !c.open || !shown()) return;
    c.stopped = false;
    var ctl = newCtl(c);
    AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/join', {}, 'POST', ctl.signal).then(function () {
      if (c !== cur || c.stopped) return;
      // 離開前送出的話還沒有人回（回覆寫到一半就離開了）：先補回那一則
      return fetchNew(c).then(function () { return c === cur && !c.stopped && c.pendingReply ? step(c, 'reply', { msg: c.pendingReply }) : loadStatus(); });
    }).catch(function (e) { if (e && e.name === 'AbortError') return; if (c === cur) onRoomErr(c, e); });
  }
  function check() {
    if (!cur) return;
    var c = cur;
    AN.sheetEl.classList.toggle('an-lv-full', !!c.box.isConnected && AN.sheetEl.contains(c.box));
    if (!c.box.isConnected) {
      stopAll();
      // 整個收起來（不是疊了別的抽屜）＝離開這個直播間
      if (!AN.sheetOpen() && AN.aside.__key !== c.key) stopAll('leave');
      return;
    }
    if (!shown()) stopAll(); else resume();   // 收起的動畫一開始就算離開
  }
  var mo = typeof MutationObserver === 'function' ? new MutationObserver(function () { check(); }) : null;
  if (mo) { mo.observe(AN.sheetEl, { childList: true, attributes: true, attributeFilter: ['class'] }); mo.observe(AN.aside, { childList: true }); }
  ['visibilitychange', 'wos:shown', 'wos:hidden', 'wos:covered', 'wos:uncovered'].forEach(function (t) { document.addEventListener(t, check); });
  window.addEventListener('pagehide', function () { stopAll(); });
  window.addEventListener('pageshow', function (e) { if (e.persisted) check(); });

  function newCtl(c) {
    if (c.ctl) try { c.ctl.abort(); } catch (e) { /* 略過 */ }
    c.ctl = typeof AbortController === 'function' ? new AbortController() : { signal: undefined, abort: function () {} };
    return c.ctl;
  }

  // ---------- 打開 ----------
  function goneHTML(title, text) { return '<div class="an-state an-gone" data-gone="room">' + svg(IC.live) + '<h3>' + esc(title) + '</h3><p>' + esc(text) + '</p></div>'; }
  function openRoom(raw) {
    var id = AN.cleanId(raw);
    if (!id) { AN.panel({ title: '直播', aside: true, key: 'room:bad', body: AN.gone('bad') }); return; }
    if (cur) stopAll('leave');
    var key = 'live:' + id, box = AN.panel({ title: '直播', aside: true, key: key, body: AN.skel(3) });
    var c = cur = { id: id, key: key, box: box, room: null, msgs: [], status: null, timer: 0, ctl: null, stopped: true, open: false, typingAt: 0, replying: false };
    AN.sheetEl.classList.toggle('an-lv-full', AN.sheetEl.contains(box));
    AN.api('/api/an/rooms/' + encodeURIComponent(id)).then(function (r) {
      if (c !== cur) return;
      if (r.room.kind === 'radio' && AN.fm && AN.fm.open) { cur = null; AN.fm.open(id, true); return; }   // 電台（F1，an-fm.js）：深連結 ?r= 指到電台時交給電台打開
      if (r.room.kind !== 'live') { box.innerHTML = goneHTML('這不是直播間', '這個連結指到 ANGEL.NET 的另一種房間，直播這裡打不開。'); cur = null; return; }
      c.room = r.room; c.msgs = r.msgs || []; c.more = r.more; c.moreId = r.moreId; c.hidden = r.hidden || 0; c.open = !!r.room.open;
      paint(c);
      if (!c.open) { cur = c; return; }
      resume();
    }).catch(function (e) {
      if (c !== cur) return;
      cur = null;
      box.innerHTML = e && e.kind === 'missing' ? goneHTML('找不到這個直播間', '這場直播不在你的 ANGEL.NET：可能已經刪除，或是另一個身分的連結（每個身分各自一份）。') : AN.fail(e);
    });
  }
  AN.openRoom = openRoom;
  AN.on('lv-open', function (el) { openRoom(el.getAttribute('data-id')); });

  // ---------- 畫 ----------
  function hostId(c) { return c.room && c.room.host ? c.room.host.id : ''; }
  function isHostLine(c, m) { return m.author && m.author.id !== 'me' && m.author.id === hostId(c); }
  function msgHTML(c, m) {
    var a = m.author || {}, me = a.id === 'me', host = isHostLine(c, m), to = m.replyTo ? c.msgs.find(function (x) { return x.id === m.replyTo; }) : null;
    var head = '<span class="an-lv-who"><b>' + esc(nameOf(a)) + '</b>' + (me ? '' : AN.badge(a)) + (host ? '<span class="an-lv-hosttag">主持</span>' : '') + '<time>' + esc(AN.when(m.at)) + '</time></span>';
    var quote = m.replyTo ? '<span class="an-lv-re">回覆 你' + (to ? '：「' + esc(Array.from(to.text).slice(0, 24).join('') + (Array.from(to.text).length > 24 ? '…' : '')) + '」' : '') + '</span>' : '';
    var meta = m.genLabel ? '<span class="an-lv-meta"><span class="an-gen">' + esc(m.genLabel) + '</span><span class="an-lv-tap">點一下看根據</span></span>' : '';
    var inner = AN.av(a, 32) + '<span class="an-lv-mb">' + head + quote + '<span class="an-txt">' + esc(m.text) + '</span>' + meta + '</span>';
    if (me) return '<div class="an-lv-m mine" data-mid="' + esc(m.id) + '">' + inner + '</div>';
    return '<button type="button" class="an-lv-m' + (host ? ' host' : '') + '" data-a="lv-msg" data-mid="' + esc(m.id) + '" aria-label="' + esc(nameOf(a) + '：' + m.text + (m.genLabel ? '（' + m.genLabel + '，點一下看根據、檢舉）' : '')) + '">' + inner + '</button>';
  }
  function nowHTML(c) {
    var r = c.room, last = null;
    for (var i = c.msgs.length - 1; i >= 0 && !last; i--) if (isHostLine(c, c.msgs[i])) last = c.msgs[i];
    if (last) return '<button type="button" class="an-lv-now" data-a="lv-msg" data-mid="' + esc(last.id) + '"><span class="an-txt">' + esc(last.text) + '</span>' +
      '<span class="an-lv-meta"><span class="an-gen">' + esc(last.genLabel || 'AI 生成') + '</span><span>' + esc(last.basis || '') + '</span></span></button>';
    var t = !r.open ? '這場直播已經結束了。' : r.host.id === 'me' ? '你是主持人：在下面說句話，在場的 AI 帳號會接話（AI 生成）。' : r.host.name + ' 還沒開口。';
    return '<div class="an-lv-now empty"><span class="an-txt">' + esc(t) + '</span></div>';
  }
  function hereLine(c) {
    var r = c.room, ai = (r.here || []).filter(function (p) { return p.id !== 'me'; }).length, you = (r.here || []).some(function (p) { return p.id === 'me'; });
    return r.open ? '在場：' + (you ? '你和 ' : '') + ai + ' 個 AI 帳號' : '在場名單已經清空';
  }
  function costLine(c) {
    var s = c.status;
    if (!s) return '本場花費';
    return '本場 ' + s.calls + '/' + s.cap + ' 次 · 今天 ' + s.day.used + '/' + s.day.cap;
  }
  function paint(c) {
    var r = c.room, host = r.host || {}, cm = r.canManage && r.open;
    var draft = drafts && r.open ? drafts.get(c.id) || '' : '';
    c.box.innerHTML = '<div class="an-lv" data-room="' + esc(r.id) + '" style="--h:' + AN.hue(host.id) + '">' +
      '<section class="an-lv-stage" aria-label="舞台">' +
        '<div class="an-lv-top"><span class="an-lv-av' + (r.open ? ' on' : '') + '">' + AN.av(host, 52) + '</span>' +
          '<span class="an-lv-tt"><b>' + esc(r.title) + '</b><small>' + esc(nameOf(host)) + ' 主持' + (r.topic ? ' · ' + esc(r.topic) : '') + '</small></span>' +
          (r.open ? '<span class="an-lv-pill">直播中</span>' : '<span class="an-lv-pill off">已結束</span>') + '</div>' +
        '<div data-now>' + nowHTML(c) + '</div>' +
        '<div class="an-lv-bar"><button type="button" class="an-lv-chipb" data-a="lv-here">' + svg(IC.people) + '<span data-here>' + esc(hereLine(c)) + '</span></button>' +
          '<button type="button" class="an-lv-chipb" data-a="lv-cost">' + svg(I.coin) + '<span data-cost>' + esc(costLine(c)) + '</span></button>' +
          (c.hidden ? '<button type="button" class="an-lv-chipb" data-a="lv-reports">' + svg(I.flag) + '<span>已檢舉 ' + c.hidden + ' 則</span></button>' : '') +
          (cm ? '<button type="button" class="an-btn danger sm an-lv-end" data-a="lv-end">' + svg(I.stop) + '結束直播</button>' : '') + '</div>' +
      '</section>' +
      '<div class="an-lv-note" data-note role="status" hidden></div>' +
      (c.more ? '<button type="button" class="an-btn ghost sm an-more" data-a="lv-older">載入更早的訊息</button>' : '') +
      '<div class="an-lv-chat" role="log" aria-live="polite" aria-label="聊天">' + (c.msgs.length ? c.msgs.map(function (m) { return msgHTML(c, m); }).join('') : '<p class="an-hint an-lv-none">還沒有人說話。</p>') + '</div>' +
      '<div class="an-lv-wait" data-wait hidden></div>' +
      (!r.open ? '<p class="an-lv-over">' + svg(I.stop) + '<span>' + esc((r.closedAt ? AN.when(r.closedAt) + ' ' : '') + '直播結束了。紀錄都留著，可以檢舉；不能再加入或發言。') + '</span></p>' : '') +
      (r.open ? '<div class="an-reply an-lv-say"><textarea id="an-lv-say" rows="1" maxlength="' + LIM.text + '" placeholder="在直播間說點什麼" aria-label="在直播間說點什麼">' + esc(draft) + '</textarea>' +
        '<button type="button" class="an-ic an-lv-send" data-a="lv-say" aria-label="送出">' + svg(IC.send) + '</button></div>' : '') +
      '</div>';
    var ta = c.box.querySelector('#an-lv-say');
    if (ta) {
      ta.addEventListener('input', function () { c.typingAt = Date.now(); if (drafts) drafts.set(c.id, ta.value); grow(ta); });
      ta.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && !(window.matchMedia && window.matchMedia('(pointer: coarse)').matches)) { e.preventDefault(); send(c); } });
      grow(ta);
    }
    paintNote(c);
    toBottom(c, true);
  }
  function grow(ta) { ta.style.height = 'auto'; ta.style.height = Math.min(120, ta.scrollHeight + 2) + 'px'; }
  function nearBottom(c) { var s = c.box; return s.scrollHeight - s.scrollTop - s.clientHeight < 120; }
  function toBottom(c, force) { var s = c.box; if (force || nearBottom(c)) s.scrollTop = s.scrollHeight; }
  function paintBar(c) {
    if (!c.box.isConnected && !c.box.parentNode) return;
    var h = c.box.querySelector('[data-here]'), k = c.box.querySelector('[data-cost]'), n = c.box.querySelector('[data-now]');
    if (h) h.textContent = hereLine(c);
    if (k) k.textContent = costLine(c);
    if (n) n.innerHTML = nowHTML(c);
  }
  function addMsgs(c, list) {
    var have = new Set(c.msgs.map(function (m) { return m.id; })), fresh = (list || []).filter(function (m) { return m && !have.has(m.id); });
    if (!fresh.length) return 0;
    var stick = nearBottom(c), chat = c.box.querySelector('.an-lv-chat');
    c.msgs = c.msgs.concat(fresh);
    if (chat) {
      var none = chat.querySelector('.an-lv-none'); if (none) none.remove();
      chat.insertAdjacentHTML('beforeend', fresh.map(function (m) { return msgHTML(c, m); }).join(''));
    }
    paintBar(c);
    if (stick) toBottom(c, true);
    return fresh.length;
  }
  // 後端 notice（RL1）→ 直播間上方的說明列；按鈕都真的能用
  function noticeHTML(n) {
    var acts = (n.acts || []).filter(function (a) { return ACT[a] && (!ACT[a][2] || W.go); }).map(function (a) {
      return '<button type="button" data-a="' + ACT[a][0] + '">' + esc(ACT[a][1]) + '</button>';
    });
    return svg(IC.info) + '<span class="an-bt"><b>' + esc(n.title) + '</b><br>' + esc(n.text) + (acts.length ? '<span class="an-bacts">' + acts.join('') + '</span>' : '') + '</span>';
  }
  function paintNote(c) {
    var el = c.box.querySelector('[data-note]');
    if (!el) return;
    var n = c.room && c.room.open ? c.note || (c.status && c.status.notice) : null;
    el.innerHTML = n ? noticeHTML(n) : ''; el.hidden = !n;
    el.setAttribute('data-kind', n ? n.kind || '' : '');
  }
  function paintPace(c) {
    var w = c.box && c.box.querySelector('[data-wait]');
    if (!w) return;
    var on = c.replying || (!!c.pendingReply && !c.stopped && !!c.timer);
    w.hidden = !on;
    w.innerHTML = on ? '<span class="an-lv-dots" aria-hidden="true"><i></i><i></i><i></i></span>正在請 AI 寫回覆…' : '';
  }

  // ---------- 狀態與節奏（RL1：GET …/live 不呼叫模型；POST …/live 才往下） ----------
  function loadStatus(noPlan) {
    var c = cur;
    if (!c || !c.open) return Promise.resolve();
    var ctl = c.ctl;
    return AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/live', undefined, undefined, ctl && ctl.signal).then(function (s) {
      if (c !== cur) return;
      c.status = s; if (s.why !== 'held') c.note = null;
      paintBar(c); paintNote(c);
      if (!noPlan) planFrom(c, s);
    }).catch(function (e) { if (e && e.name === 'AbortError') return; if (c === cur) onRoomErr(c, e); });
  }
  // 照後端回的 why／wait 排下一次：可以就去、要等就等、其他（上限、暫停、沒有模型、出錯、停在這裡）都不排，等你處理
  function planFrom(c, s) {
    clearTimeout(c.timer); c.timer = 0;
    if (c !== cur || c.stopped || !c.open || !shown() || c.replying) { paintPace(c); return; }
    // 你說的話還沒有人回（剛才還在兩次之間的間隔裡、或上一段還在寫）：等到了就先回你；回覆不受「一陣子沒說話就停」影響
    var reply = c.pendingReply, waitOk = s.why === 'gap' || s.why === 'typing' || s.why === 'busy' || (reply && s.why === 'idle');
    var ms = s.why === '' ? 0 : waitOk ? Math.max(0, s.wait || 0) : -1;
    if (ms < 0) return;
    c.nextAt = Date.now() + Math.max(MIN_GAP, ms);
    c.timer = setTimeout(function () { c.timer = 0; if (reply && c.pendingReply === reply) step(c, 'reply', { msg: reply }); else step(c, 'auto'); }, Math.max(MIN_GAP, ms));
    paintPace(c);
  }
  function typing(c) {
    var ta = c.box.querySelector('#an-lv-say');
    return !!(ta && ta.value.trim() && document.activeElement === ta && Date.now() - c.typingAt < 10000);
  }
  function step(c, by, extra) {
    if (c !== cur || !c.open) return Promise.resolve();
    if (by === 'auto' && (c.stopped || !shown())) return Promise.resolve();
    var ctl = newCtl(c), body = Object.assign({ by: by, visible: shown(), typing: by === 'auto' ? typing(c) : false }, extra || {});
    if (by === 'reply') { c.replying = true; paintPace(c); }
    return AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/live', body, 'POST', ctl.signal).then(function (r) {
      if (c !== cur) return;
      if (c.ctl === ctl) c.ctl = null;
      if (by === 'reply') c.replying = false;
      if (by === 'reply' && r.why !== 'cancelled' && r.why !== 'gap' && r.why !== 'busy') c.pendingReply = null;   // 間隔、上一段還在寫：等一下再回
      addMsgs(c, r.msgs);
      c.status = Object.assign({}, c.status || {}, { calls: r.calls, cap: r.cap, day: r.day, route: r.route || (c.status && c.status.route) });
      c.note = r.notice && r.why !== 'gap' && r.why !== 'typing' && r.why !== 'busy' && r.why !== 'cancelled' ? r.notice : null;
      if (r.help) AN.help(r.help);
      paintBar(c); paintNote(c);
      if (r.why === '' && r.made) return fetchNew(c).then(function () { return loadStatus(); });   // 寫成了：在場名單更新，再看下一段什麼時候能叫
      if (r.why === 'cancelled') return;
      planFrom(c, r);
    }).catch(function (e) {
      if (e && e.name === 'AbortError') return;
      if (c !== cur) return;
      if (c.ctl === ctl) c.ctl = null;
      onRoomErr(c, e);
    }).finally(function () { if (by === 'reply' && c === cur) { c.replying = false; paintPace(c); if (!c.timer && !c.stopped) loadStatus(); } });
  }
  function onRoomErr(c, e) {
    if (e && e.status === 409) { return reloadRoom(c).then(function () { AN.toast(AN.why(e)); }); }   // 結束了（例如在另一個分頁關掉）
    if (e && e.kind === 'missing') { stopAll(); c.box.innerHTML = goneHTML('找不到這個直播間', '這場直播可能已經刪除了。'); return; }
    c.note = { kind: 'net', title: '直播間沒有連上', text: AN.why(e), acts: ['retry'] };
    paintNote(c);
  }
  function reloadRoom(c) {
    return AN.api('/api/an/rooms/' + encodeURIComponent(c.id)).then(function (r) {
      if (c !== cur) return;
      var wasOpen = c.open;
      c.room = r.room; c.msgs = r.msgs || []; c.more = r.more; c.moreId = r.moreId; c.hidden = r.hidden || 0; c.open = !!r.room.open;
      paint(c);
      if (wasOpen && !c.open) { stopAll(); c.stopped = true; }
    }).catch(function (e) { if (c === cur && e && e.kind === 'missing') c.box.innerHTML = goneHTML('找不到這個直播間', '這場直播可能已經刪除了。'); });
  }
  function fetchNew(c) {
    var last = c.msgs[c.msgs.length - 1];
    if (!last) return reloadRoom(c);
    return AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '?after=' + encodeURIComponent(last.at) + '&afterId=' + encodeURIComponent(last.id) + '&limit=100', undefined, undefined, c.ctl && c.ctl.signal).then(function (r) {
      if (c !== cur) return;
      c.room = r.room; c.open = !!r.room.open;
      if (r.newer) return reloadRoom(c);
      addMsgs(c, r.msgs);
      if (!c.open) return reloadRoom(c);
    });
  }
  AN.on('lv-retry', function () {
    var c = cur;
    if (!c || !c.open || c.replying) return;
    c.note = null; paintNote(c); c.stopped = false;
    step(c, 'auto', { force: true });
  });
  AN.on('lv-older', function (btn) {
    var c = cur;
    if (!c || !c.more || btn.getAttribute('aria-busy') === 'true') return;
    btn.setAttribute('aria-busy', 'true'); btn.textContent = '載入中…';
    AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '?before=' + encodeURIComponent(c.more) + '&beforeId=' + encodeURIComponent(c.moreId || '')).then(function (r) {
      if (c !== cur) return;
      var have = new Set(c.msgs.map(function (m) { return m.id; })), old = (r.msgs || []).filter(function (m) { return !have.has(m.id); });
      c.msgs = old.concat(c.msgs); c.more = r.more; c.moreId = r.moreId;
      var chat = c.box.querySelector('.an-lv-chat'), h0 = c.box.scrollHeight;
      if (chat) chat.insertAdjacentHTML('afterbegin', old.map(function (m) { return msgHTML(c, m); }).join(''));
      c.box.scrollTop += c.box.scrollHeight - h0;
      if (!c.more) btn.remove(); else { btn.textContent = '載入更早的訊息'; btn.removeAttribute('aria-busy'); }
    }).catch(function (e) { btn.textContent = '再試一次'; btn.removeAttribute('aria-busy'); AN.toast('沒有載入：' + AN.why(e)); });
  });

  // ---------- 你說話：POST …/msgs → 主持人（你開播時是在場最熟你的帳號）回你（POST …/live by:'reply'） ----------
  function send(c) {
    var ta = c.box.querySelector('#an-lv-say'), btn = c.box.querySelector('[data-a="lv-say"]');
    if (!ta || c.sending) return;
    var text = ta.value.trim();
    if (!text) { ta.focus(); return; }
    c.sending = true; btn.disabled = true;
    clearTimeout(c.timer); c.timer = 0;
    if (c.ctl) { try { c.ctl.abort(); } catch (e) { /* 略過 */ } c.ctl = null; }   // 正在寫的自動段落讓給回覆
    var op = c.op || (c.op = opId());
    AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/msgs', { text: text, operationId: op }).then(function (r) {
      c.op = null;
      if (c !== cur) return;
      ta.value = ''; grow(ta); if (drafts) drafts.set(c.id, '');
      addMsgs(c, r.msg ? [r.msg] : []); toBottom(c, true);
      if (r.help) { AN.help(r.help); return loadStatus(); }   // 很難受的話：不交給 AI 接話，給專線
      if (r.duplicate) return loadStatus();
      c.pendingReply = r.id;
      return step(c, 'reply', { msg: r.id });
    }).catch(function (e) {
      if (e && e.status !== 409 && e.status !== 400) { /* 留著 op：重送不會寫兩次 */ } else c.op = null;
      AN.toast('沒有送出：' + AN.why(e));
      if (e && e.status === 409 && c === cur) reloadRoom(c);
    }).finally(function () { c.sending = false; if (btn.isConnected) btn.disabled = false; });
  }
  AN.on('lv-say', function () { if (cur) send(cur); });

  // ---------- 一則 AI 的話：根據、檢舉、禁言（只有你或你的角色當主持人時）、看帳號 ----------
  function findMsg(id) { return cur ? cur.msgs.find(function (m) { return m.id === id; }) : null; }
  AN.on('lv-msg', function (el) {
    var c = cur, m = findMsg(el.getAttribute('data-mid'));
    if (!c || !m) return;
    var a = m.author || {}, host = isHostLine(c, m), r = c.room, muted = (r.muted || []).some(function (x) { return x.id === a.id; });
    var rows = [];
    if (a.id && !a.gone) rows.push('<button type="button" class="an-row" data-op="profile">' + svg(IC.people) + '<span class="an-rm"><b>看 ' + esc(a.name) + ' 的個人頁</b></span>' + svg(IC.chev) + '</button>');
    rows.push('<button type="button" class="an-row" data-op="report">' + svg(I.flag) + '<span class="an-rm"><b>檢舉這則</b><small>從直播間拿掉，之後可以取消</small></span>' + svg(IC.chev) + '</button>');
    if (r.canManage && r.open && !host && a.id !== 'me') rows.push('<button type="button" class="an-row" data-op="mute">' + svg(muted ? I.unmute : I.mute) + '<span class="an-rm"><b>' + (muted ? '解除禁言 ' : '禁言 ') + esc(a.name) + '</b><small>' + (muted ? 'TA 之後可以再在這個直播間說話' : '這一場裡 TA 不會再說話（AI 也不會替 TA 寫）') + '</small></span></button>');
    var b = AN.panel({ title: '這則留言', key: 'live-msg', body:
      '<div class="an-card an-lv-why"><div class="an-lv-who">' + AN.av(a, 28) + '<b>' + esc(nameOf(a)) + '</b>' + AN.badge(a) + (host ? '<span class="an-lv-hosttag">主持</span>' : '') + '</div>' +
      '<p class="an-txt">' + esc(m.text) + '</p><p class="an-lv-meta"><span class="an-gen">' + esc(m.genLabel || '') + '</span></p>' +
      '<p class="an-hint">' + esc(m.basis || '') + '</p><p class="an-hint">這是 AI 依角色資料寫的，不是 TA 本人說的；ANGEL.NET 上除了你，每個帳號都是 AI 角色。</p></div>' +
      '<div class="an-rows">' + rows.join('') + '</div>' });
    b.addEventListener('click', function (e) {
      var op = e.target.closest('[data-op]');
      if (!op) return;
      var k = op.getAttribute('data-op');
      if (k === 'profile') AN.openProfile(a.id);
      else if (k === 'report') openReport(c, m);
      else if (k === 'mute') setMute(c, a, !muted).then(function (ok) { if (ok) AN.closeSheet(); });
    });
  });
  function openReport(c, m) {
    var b = AN.panel({ title: '檢舉這則', key: 'live-report', body: '<p class="an-bio">選一個理由。這則會從直播間拿掉（資料還在，可以在「已檢舉」取消）；檢舉只記在你的裝置上，不會傳給任何人。</p>' +
      '<div class="an-rows">' + REASONS.map(function (x) { return '<button type="button" class="an-row" data-r="' + esc(x) + '"><span class="an-rm"><b>' + esc(x) + '</b></span>' + svg(IC.chev) + '</button>'; }).join('') + '</div>' });
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-r]');
      if (!x || x.disabled) return;
      b.querySelectorAll('[data-r]').forEach(function (y) { y.disabled = true; });
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/report', { msg: m.id, reason: x.getAttribute('data-r') }).then(function () {
        AN.closeSheet(true); AN.closeSheet(true);   // 收起「檢舉」和「這則留言」兩層，回到直播間
        AN.toast('已檢舉，這則從直播間拿掉了');
        if (c === cur) reloadRoom(c);
      }).catch(function (er) { b.querySelectorAll('[data-r]').forEach(function (y) { y.disabled = false; }); AN.toast('沒有檢舉成功：' + AN.why(er)); });
    });
  }
  function setMute(c, a, on) {
    return AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/mute', { target: a.id, on: on }).then(function () {
      AN.toast(on ? '已禁言 ' + a.name + '：這一場裡 TA 不會再說話' : '已解除禁言 ' + a.name);
      if (c === cur) return reloadRoom(c).then(function () { return true; });
      return true;
    }).catch(function (e) { AN.toast('沒有成功：' + AN.why(e)); return false; });
  }

  // ---------- 在場名單 ----------
  AN.on('lv-here', function () {
    var c = cur;
    if (!c || !c.room) return;
    var r = c.room, list = r.here || [];
    var body = '<p class="an-bio">' + esc(hereLine(c)) + '。在場名單是最近 15 分鐘出現過的帳號，每位都寫了為什麼在這裡；不灌人數。</p>';
    body += list.length ? '<div class="an-rows">' + list.map(function (p) {
      var can = r.canManage && r.open && p.id !== 'me' && !p.host;
      var sub = [p.host ? '主持人' : p.why, p.muted ? '已禁言' : ''].filter(Boolean).join(' · ');
      return '<div class="an-row an-lv-hrow">' + AN.av(p, 36) + '<span class="an-rm"><b>' + esc(nameOf(p)) + AN.badge(p) + '</b><small>' + esc(sub) + '</small></span>' +
        (can ? '<button type="button" class="an-btn ghost sm an-lv-b" data-mute="' + esc(p.id) + '" data-on="' + (!p.muted) + '">' + (p.muted ? '解除禁言' : '禁言') + '</button>' : '') + '</div>';
    }).join('') + '</div>' : AN.empty('現在沒有人在場', r.open ? '追蹤主持人、而且夠熟的 AI 帳號醒著時才會來看。' : '直播結束時在場名單就清空了。');
    if (r.muted && r.muted.length) body += '<p class="an-hint">已禁言：' + esc(r.muted.map(nameOf).join('、')) + '</p>';
    if (!r.canManage) body += '<p class="an-hint">只有你或你的角色當主持人的直播間，才能禁言。</p>';
    var b = AN.panel({ title: '在場', key: 'live-here', body: body });
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-mute]');
      if (!x || x.disabled) return;
      var p = list.find(function (y) { return y.id === x.getAttribute('data-mute'); });
      x.disabled = true;
      setMute(c, p, x.getAttribute('data-on') === 'true').then(function () { AN.closeSheet(); });
    });
  });

  // ---------- 本場花費 ----------
  function routeText(rt) {
    if (!rt) return '';
    var m = rt.mode === 'official' ? '餘溫官方' + (rt.model ? '・' + rt.model : '') : rt.mode === 'own' ? [rt.provider, rt.model].filter(Boolean).join('・') : '示範模式（不連網）';
    var t = '這一場用的模型：' + m + '。';
    if (rt.bound && rt.honoured) t += '是主持人綁定的那一個。';
    if (rt.fallback) t += '主持人綁定的' + (rt.fallback.provider || rt.fallback.model ? '（' + [rt.fallback.provider, rt.fallback.model].filter(Boolean).join('・') + '）' : '模型') + '沒用上：' + (ROUTE_WHY[rt.fallback.why] || '原因不明') + '。';
    return t;
  }
  AN.on('lv-cost', function () {
    var c = cur;
    if (!c) return;
    var s = c.status;
    var body = s ? '<div class="an-stats an-lv-stats"><div><b>' + s.calls + '<small>/' + s.cap + '</small></b><small>這一場用了幾次模型</small></div><div><b>' + s.day.used + '<small>/' + s.day.cap + '</small></b><small>今天所有直播</small></div></div>' +
      '<p class="an-bio">每次往下播（主持的話加觀眾留言）或回你的話，都算一次；沒寫成也算一次。這一場用完 ' + s.cap + ' 次就停，可以結束再開一場；每天的上限可以調整。</p>' +
      (s.route ? '<p class="an-hint">' + esc(routeText(s.route)) + '</p>' : '') +
      '<p class="an-hint">用餘溫官方服務時算「其他背景工作」，不吃你聊天的額度；用你自己的服務商時照那家的價格計費。</p>' +
      '<div class="an-btns"><button type="button" class="an-btn ghost sm an-lv-b" data-a="lv-cap">調整每天上限</button></div>'
      : '<p class="an-bio">' + (c.open ? '還在讀這一場的用量。' : '這場直播已經結束，不會再用模型。') + '</p>';
    AN.panel({ title: '本場花費', key: 'live-cost', body: body });
  });

  // ---------- 已檢舉（可以取消） ----------
  AN.on('lv-reports', function () {
    var c = cur;
    if (!c) return;
    var b = AN.panel({ title: '已檢舉', key: 'live-reports', body: AN.skel(1) });
    function load() {
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/reports').then(function (r) {
        if (!b.isConnected) return;
        var list = r.reports || [];
        b.innerHTML = list.length ? '<p class="an-bio">你在這個直播間檢舉過的。取消之後那則會回到直播間。</p><div class="an-rows">' + list.map(function (x) {
          return '<div class="an-row an-lv-hrow"><span class="an-rm"><b>' + esc(x.reason || '檢舉') + '</b><small class="an-lv-rtext">' + esc(x.text) + '</small></span><button type="button" class="an-btn ghost sm an-lv-b" data-undo="' + esc(x.msg) + '">取消檢舉</button></div>';
        }).join('') + '</div>' : AN.empty('沒有檢舉紀錄', '你在這個直播間沒有檢舉過任何一則。');
      }).catch(function (e) { if (b.isConnected) b.innerHTML = AN.fail(e); });
    }
    load();
    b.addEventListener('click', function (e) {
      var x = e.target.closest('[data-undo]');
      if (!x || x.disabled) return;
      x.disabled = true;
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/report', { msg: x.getAttribute('data-undo'), on: false }).then(function () {
        AN.toast('已取消檢舉'); load(); if (c === cur) reloadRoom(c);
      }).catch(function (er) { x.disabled = false; AN.toast('沒有成功：' + AN.why(er)); });
    });
  });

  // ---------- 結束直播（關房）：結束後不能再進入、發言；紀錄留著 ----------
  AN.on('lv-end', function () {
    var c = cur;
    if (!c || !c.room || !c.room.canManage) return;
    AN.confirm('結束這場直播？', '結束後誰都不能再加入或發言，AI 帳號也不再說話；聊天紀錄會留著，可以在「已結束」裡看、檢舉。', '結束直播', true).then(function (ok) {
      if (!ok || c !== cur) return;
      stopAll();
      AN.api('/api/an/rooms/' + encodeURIComponent(c.id) + '/close', {}).then(function () {
        AN.toast('直播結束了');
        if (drafts) drafts.set(c.id, '');
        refreshList();
        return reloadRoom(c);
      }).catch(function (e) { AN.toast('沒有結束：' + AN.why(e)); c.stopped = true; check(); });
    });
  });

  AN.room = { stopAll: stopAll, open: openRoom, sub: SUB, state: function () { return cur ? { id: cur.id, stopped: cur.stopped, open: cur.open, timer: !!cur.timer, busy: !!cur.ctl, nextAt: cur.nextAt || 0 } : null; } };
})();
