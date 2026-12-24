/* 聊天室（os/Main.dc.html）正式模式：把原型留下的假資料、死按鈕換成真的，接不到真資料就不顯示
 * 原型（設計稿）的這幾塊在 WOS.live 時一直照劇本跑：
 * - 輸入框上方的快捷鈕「討個紅包」：只在畫面上塞一句範本台詞＋假紅包，不送出也不存檔
 *   → 改成真的送一句「今天可以給我一個紅包嗎？」給 TA；要不要發、發多少由 TA 決定（後端有真的發紅包工具 wallet_send_red_packet）。
 * - 「把這張換成頭像／換成朋友圈背景／換回之前的頭像／改個暱稱／換個簽名／把那則動態置頂」：正式模式沒有對應的後端，按了只多一則沒送出的泡泡
 *   → 正式模式不顯示（示範模式照舊）。
 * - 名字下面那行每位角色都寫死「在線」→ 換成 TA 照作息算出來的狀態（/api/characters/:id/state 的 presence：有空／忙碌中／休息中）。
 * - 左滑的心情面板：TA 的今日心情用日期公式算、心情小記沿用範本角色的句子、日曆上每一天的心情點也是公式
 *   → 今日心情換成 TA 現在的情緒（同一支 API 的 label；角色設定「不顯示心情」時後端不給表情，這裡就不顯示）。
 *   → 月曆標「模擬心情」：TA 的點來自這台裝置的狀態快照（os/state-engine.js 的 WarmthState.history，保留 90 天），
 *     每天取最後一筆、五個基礎情緒裡最高的一項（os/mood-store.js 的 sim.days）；沒有快照的日子不上色，不顯示心情時整個不上色。
 *   → 「你」的空心點和「我的今日心情」讀心情日曆的存檔（os/mood-store.js，warmth.mood.v1）。
 * 狀態每 5 分鐘最多問一次；後端在頁內，不花模型額度。快照每位角色每個月最多 1 分鐘讀一次，只在心情面板打開時讀。
 * - 「你不在的時候」可以收起來（2026-12-24）：收起後只剩標題和筆數一條，再按展開。記在 localStorage「warmth.away.fold」，之後新的一段也先收著。
 * - 「你不在的時候」（L3，2026-12-17）：你離開 3 小時以上再打開私聊，訊息列表上方一張可以關掉的卡片，標「模擬生活紀錄」，
 *   列出這段時間 TA 的生活模擬已經寫下的紀錄（GET /api/characters/:id/away?records=1：只讀，不叫模型、不補算生活、不寫資料庫、不排主動訊息）；
 *   點其中一筆打開生命檔案的「經歷」。「誰可以主動找你」不讓 TA 主動（含一鍵暫停）、拉黑／暫停互動／限制主動、關了「分享生活」都不顯示（後端判斷）。
 *   同一段期間（角色＋你最後一次傳訊息的時間）只出現一次：記在 localStorage「warmth.away.seen」（依身分隔離，最多 300 位角色，滿了照實說）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W) return;
  var DEAD = { '把這張換成頭像': 1, '換成朋友圈背景': 1, '換回之前的頭像': 1, '改個暱稱': 1, '換個簽名': 1, '把那則動態置頂': 1 };
  var PRES = { free: '有空', busy: '忙碌中', asleep: '休息中' };
  var TTL = 5 * 60 * 1000, SIM_TTL = 60 * 1000;
  // 心情日曆的存檔（你自己的心情）和讀快照的小工具；別的頁或分頁改了紀錄就重畫
  function moodStore() { return window.YWMoodStore || null; }
  if (W.live && !window.YWMoodStore) {
    try {
      var sc = document.createElement('script'); sc.src = 'mood-store.js';
      sc.onload = function () { var i = W.instance && W.instance(); if (i && i.__chatReal) { var S = moodStore(); if (S) S.on(function () { if (i.state && i.state.side) i.setState({}); }); i.setState({}); } };
      document.head.appendChild(sc);
    } catch (e) { /* 略過：只是少了你自己的點 */ }
  }

  W.adapt('Main', function (inst) {
    if (!W.live || !inst || inst.__chatReal || typeof inst.renderVals !== 'function') return;
    inst.__chatReal = true;
    var cache = {}, inflight = {}, sims = {};
    if (moodStore()) moodStore().on(function () { if ((inst.state || {}).side) inst.setState({}); });

    function idOf(who) {
      try { var c = inst.__live && inst.__live.charOf && inst.__live.charOf[who]; return (c && c.id) || ''; } catch (e) { return ''; }
    }
    // 取 TA 現在的狀態（快取 5 分鐘）；回來之後重畫一次
    function stateOf(who) {
      var id = idOf(who); if (!id) return null;
      var c = cache[id];
      if ((!c || Date.now() - c.at > TTL) && !inflight[id] && !document.hidden) {
        inflight[id] = true;
        W.api('/api/characters/' + encodeURIComponent(id) + '/state').then(function (st) {
          inflight[id] = false;
          cache[id] = { at: Date.now(), st: st && !st.error ? st : null };
          if ((inst.state || {}).who === who) inst.setState({});
        }, function () { inflight[id] = false; cache[id] = { at: Date.now(), st: null }; });
      }
      return c ? c.st : null;
    }
    // TA 這個月的模擬心情（狀態快照）：只在心情面板打開時讀，每位角色每個月最多 1 分鐘一次
    function simOf(id, y, m0) {
      var S = moodStore(); if (!S || !id) return null;
      var k = id + '|' + y + '-' + m0, c = sims[k];
      // 狀態引擎還沒載完（聊天頁最後才載）：3 秒後再試
      var ttl = c && c.st === 'engine' ? 3000 : SIM_TTL;
      if ((!c || (!c.busy && Date.now() - c.at > ttl)) && !document.hidden) {
        c = sims[k] = { at: Date.now(), busy: true, st: c ? c.st : 'loading', days: c ? c.days : {} };
        S.sim.days(id, y, m0).then(function (r) {
          sims[k] = { at: Date.now(), busy: false, st: r && r.ok ? 'ok' : (r && r.why) || 'store', days: (r && r.ok && r.days) || {} };
          if ((inst.state || {}).side) inst.setState({});
        });
      }
      return c;
    }
    function hm(at) { var d = new Date(at); return (d.getHours() < 10 ? '0' : '') + d.getHours() + ':' + (d.getMinutes() < 10 ? '0' : '') + d.getMinutes(); }
    // 情緒名稱 → 設計稿四張臉之一（只用來挑表情線條與顏色，文字用 TA 真的情緒）
    function faceOf(label) {
      var M = inst.MOODS || [];
      var t = String(label || '');
      var i = /開心|愉快|雀躍|興奮|高興|甜|期待|滿足|得意/.test(t) ? 2 : /累|疲|睏|倦|乏/.test(t) ? 3 : /想|念|寂寞|落寞|委屈|難過|低落|失落|悶|煩|氣|不安/.test(t) ? 0 : 1;
      return M[i] || null;
    }
    function askPacket() {
      try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ }
      inst.send('今天可以給我一個紅包嗎？');
    }

    // ---- 你不在的時候（L3）：只讀已經存在的模擬生活紀錄，不叫模型 ----
    var AWAY_KEY = 'warmth.away.seen', AWAY_CAP = 300, AWAY_TTL = 10 * 60 * 1000, AWAY_ROWS = 3;
    var FOLD_KEY = 'warmth.away.fold', awayFold = false;
    try { awayFold = localStorage.getItem(FOLD_KEY) === '1'; } catch (e) { /* 讀不到就照平常展開 */ }
    var awayRes = {}, awayCard = null, awaySched = false, awayMem = {};   // awayMem：這次打開聊天頁已經出現過的（存不進 localStorage 時也不會在同一次重複出現）
    function seenRead() {
      try { var o = JSON.parse(localStorage.getItem(AWAY_KEY) || 'null'); if (o && o.v === 1 && o.m && typeof o.m === 'object' && !Array.isArray(o.m)) return o; } catch (e) { /* 讀不到就當沒看過 */ }
      return { v: 1, m: {} };
    }
    // 回傳 ok：記住了；full：已經記了 300 位角色（不刪別人的紀錄，照實說）；fail：這台裝置存不了
    function seenMark(cid, since) {
      try {
        var o = seenRead();
        if (!Object.prototype.hasOwnProperty.call(o.m, cid) && Object.keys(o.m).length >= AWAY_CAP) return 'full';
        o.m[cid] = since; localStorage.setItem(AWAY_KEY, JSON.stringify(o)); return 'ok';
      } catch (e) { return 'fail'; }
    }
    function awayFetch(cid) {
      var c = awayRes[cid];
      if (c && (c.busy || Date.now() - c.at < AWAY_TTL)) return;
      awayRes[cid] = { at: Date.now(), busy: true, r: c ? c.r : null };
      W.api('/api/characters/' + encodeURIComponent(cid) + '/away?records=1').then(function (r) {
        awayRes[cid] = { at: Date.now(), busy: false, r: r && !r.error ? r : null };
        awayLater();
      }, function () { awayRes[cid] = { at: Date.now(), busy: false, r: null }; });
    }
    function escA(t) { return String(t == null ? '' : t).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function awayWhen(at) {
      var d = new Date(at), n = new Date(), y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
      var day = d.toDateString() === n.toDateString() ? '' : d.toDateString() === y.toDateString() ? '昨天 ' : (d.getMonth() + 1) + '/' + d.getDate() + ' ';
      return day + hm(at);
    }
    function awayLong(min) { return min >= 2880 ? Math.floor(min / 1440) + ' 天' : min >= 60 ? Math.floor(min / 60) + ' 小時' : min + ' 分鐘'; }
    var AWAY_IC = { life: 'M12 20c-4.5 0-7-3-7-7 3 0 5 1 7 3 0-5 2-9 6-11 1 5 0 10-6 15z', artifact: 'M5 19l1.2-4.2L15.5 5.5a2 2 0 0 1 2.9 2.9L9.1 17.8zM13.5 7.5l3 3', growth: 'M6 21V4M6 4h10l-2 3.5L16 11H6' };
    function awaySrc(it) { return it.hidden ? 'AI 沒有寫成，只有紀錄' : it.src === 'record' ? '依資料整理' : 'AI 生成'; }
    function awayStyle() {
      if (document.getElementById('ywa-css')) return;
      var st = document.createElement('style'); st.id = 'ywa-css';
      st.textContent = '.ywa{position:relative;z-index:2;flex:none;margin:8px 10px 0;padding:6px 6px 8px 14px;border-radius:20px;background:var(--cr-their,rgba(26,34,70,.86));color:var(--cr-their-ink,#EAF1FF);box-shadow:inset 0 0 0 1px var(--cr-line,rgba(190,215,255,.16)),0 14px 30px -22px rgba(0,0,0,.6);font-size:13.5px;line-height:19px;-webkit-backdrop-filter:blur(18px);backdrop-filter:blur(18px)}' +
        '.ywa-hd{position:relative;z-index:1;display:flex;align-items:center;gap:8px;min-height:44px}.ywa-hd b{font-size:15px;line-height:20px;font-weight:800;white-space:nowrap}' +
        '.ywa-chip{flex:0 1 auto;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:2px 8px;border-radius:10px;font-size:11.5px;line-height:16px;font-weight:700;background:var(--c-acc-soft,rgba(143,184,255,.18));color:var(--c-acc-ink,#B9D2FF)}' +
        '.ywa-n{display:none;font-size:12px;line-height:17px;white-space:nowrap;color:var(--cr-ink-3,rgba(220,230,255,.62))}' +
        '.ywa-f{margin-left:auto;flex:none;min-width:44px;height:44px;padding:0 8px;border:0;border-radius:22px;background:transparent;color:var(--c-acc-ink,#B9D2FF);display:flex;align-items:center;justify-content:center;gap:4px;font:inherit;font-size:13px;font-weight:700;white-space:nowrap;cursor:pointer}.ywa-f:active{background:var(--c-fill-2,rgba(255,255,255,.1))}.ywa-f svg{transform:rotate(180deg)}' +
        '.ywa.fold{padding:0 6px 0 14px}.ywa.fold .ywa-bd,.ywa.fold .ywa-chip{display:none}.ywa.fold .ywa-n{display:block}.ywa.fold .ywa-f svg{transform:none}' +
        '@media(prefers-reduced-motion:no-preference){.ywa-f svg{transition:transform .16s ease}}' +
        '.ywa-x{flex:none;width:44px;height:44px;border:0;border-radius:22px;background:transparent;color:inherit;display:flex;align-items:center;justify-content:center;cursor:pointer;opacity:.75}.ywa-x:active{background:var(--c-fill-2,rgba(255,255,255,.1))}' +
        '.ywa-sub{margin:-6px 44px 4px 0;font-size:12px;line-height:17px;color:var(--cr-ink-3,rgba(220,230,255,.62))}' +
        '.ywa-li{display:flex;align-items:center;gap:10px;width:100%;min-height:48px;margin:0;padding:6px 8px 6px 0;border:0;border-top:1px solid var(--cr-line,rgba(190,215,255,.12));background:transparent;color:inherit;font:inherit;text-align:left;cursor:pointer}.ywa-li:active{opacity:.7}' +
        '.ywa-ic{flex:none;width:30px;height:30px;border-radius:15px;display:flex;align-items:center;justify-content:center;background:var(--c-fill-2,rgba(255,255,255,.1))}' +
        '.ywa-tx{flex:1;min-width:0;display:flex;flex-direction:column}.ywa-tx b{font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.ywa-tx span{font-size:12.5px;line-height:17px;color:var(--cr-ink-3,rgba(220,230,255,.7));white-space:nowrap;overflow:hidden;text-overflow:ellipsis}' +
        '.ywa-mt{flex:none;display:flex;flex-direction:column;align-items:flex-end;gap:2px;font-size:11.5px;line-height:15px;color:var(--cr-ink-3,rgba(220,230,255,.62))}.ywa-mt i{font-style:normal;padding:0 6px;border-radius:8px;background:var(--c-fill-2,rgba(255,255,255,.1))}' +
        '.ywa-go{display:flex;align-items:center;justify-content:center;width:100%;min-height:44px;margin:2px 0 0;border:0;border-top:1px solid var(--cr-line,rgba(190,215,255,.12));background:transparent;color:var(--c-acc-ink,#B9D2FF);font:inherit;font-size:13px;font-weight:700;cursor:pointer}' +
        '.ywa-note{margin:4px 8px 0 0;font-size:12px;line-height:17px;color:var(--cr-ink-3,rgba(220,230,255,.62))}';
      document.head.appendChild(st);
    }
    function awayOpen(cid) {
      try { sessionStorage.setItem('warmth.life.char', cid); sessionStorage.setItem('warmth.life.tab', 'exp'); } catch (e) { /* 略過：生命檔案會開上次看的那位 */ }
      W.go('LifeFile.html');
    }
    // 聊天室上方「目前是示範回覆」那條（os/chat-menu.js 的 .xm-banner，疊在畫面上）出現時，卡片往下讓開，關掉的按鈕才按得到
    var awayObs = null;
    function awayGap() {
      var el = awayCard && awayCard.el;
      if (!el || !el.parentNode) return;
      var ban = document.querySelector('.xm-banner'), m = 8;
      el.style.marginTop = '8px';
      if (ban && !awayObs && window.MutationObserver) { awayObs = new MutationObserver(function () { awayGap(); }); awayObs.observe(ban, { attributes: true, attributeFilter: ['hidden', 'style', 'class'] }); }
      if (ban && !ban.hidden && ban.getClientRects().length) {
        var top = el.getBoundingClientRect().top, bot = ban.getBoundingClientRect().bottom;
        if (bot > top - 4) m = Math.round(bot - top + 16);
      }
      el.style.marginTop = m + 'px';
    }
    function awayRemove() { if (awayCard && awayCard.el && awayCard.el.parentNode) awayCard.el.parentNode.removeChild(awayCard.el); }
    function awayBuild(card) {
      var r = card.r, nm = card.name || 'TA', rows = r.items.slice(0, AWAY_ROWS), more = Math.max(0, r.total - rows.length);
      var el = document.createElement('section');
      el.className = 'ywa'; el.id = 'yw-away'; el.setAttribute('role', 'region'); el.setAttribute('aria-label', '你不在的時候：' + nm + ' 的模擬生活紀錄');
      el.innerHTML = '<div class="ywa-hd"><b>你不在的時候</b><span class="ywa-chip">模擬生活紀錄</span><span class="ywa-n">模擬紀錄 ' + r.total + ' 筆</span>' +
        '<button type="button" class="ywa-f" data-ywa="fold" aria-controls="ywa-bd"><span></span><svg aria-hidden="true" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M5 9l7 7 7-7"/></svg></button>' +
        '<button type="button" class="ywa-x" data-ywa="close" aria-label="關掉「你不在的時候」"><svg aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' +
        '<div class="ywa-bd" id="ywa-bd"><div class="ywa-sub">你離開了 ' + awayLong(r.awayMin) + '，' + escA(nm) + '的生活模擬這段時間記下 ' + r.total + ' 筆（不是 TA 傳給你的訊息）</div>' +
        rows.map(function (it) {
          var line = it.hidden ? '' : String(it.detail || '').replace(/\s+/g, ' ').trim();
          return '<button type="button" class="ywa-li" data-ywa="open" aria-label="' + escA(it.title + '，' + awayWhen(it.at) + '，' + awaySrc(it) + '，打開生命檔案的經歷') + '">' +
            '<i class="ywa-ic" aria-hidden="true"><svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + (AWAY_IC[it.kind] || AWAY_IC.life) + '"/></svg></i>' +
            '<span class="ywa-tx"><b>' + escA(it.title) + '</b>' + (line ? '<span>' + escA(line) + '</span>' : '') + '</span>' +
            '<span class="ywa-mt"><span>' + escA(awayWhen(it.at)) + '</span><i>' + escA(awaySrc(it)) + '</i></span></button>';
        }).join('') +
        '<button type="button" class="ywa-go" data-ywa="open">' + (more ? '還有 ' + more + ' 筆，在生命檔案看全部經歷 ›' : '在生命檔案看經歷 ›') + '</button>' +
        (card.mark === 'full' ? '<p class="ywa-note">這台裝置已經記了 ' + AWAY_CAP + ' 位角色「看過了」，沒辦法再記，下次打開可能會再出現一次。</p>'
          : card.mark === 'fail' ? '<p class="ywa-note">這台裝置現在存不了「看過了」（可能是私密瀏覽或空間不足），下次打開可能會再出現一次。</p>' : '') + '</div>';
      function paintFold() {
        var f = el.querySelector('.ywa-f');
        el.classList.toggle('fold', awayFold);
        f.setAttribute('aria-expanded', String(!awayFold));
        f.setAttribute('aria-label', (awayFold ? '展開' : '收起') + '「你不在的時候」');
        f.firstChild.textContent = awayFold ? '展開' : '收起';
      }
      paintFold();
      el.addEventListener('click', function (e) {
        var b = e.target && e.target.closest ? e.target.closest('[data-ywa]') : null;
        if (!b) return;
        if (b.getAttribute('data-ywa') === 'close') { card.closed = true; awayRemove(); awayCard = null; return; }
        if (b.getAttribute('data-ywa') === 'fold') {
          awayFold = !awayFold; paintFold();
          try { if (awayFold) localStorage.setItem(FOLD_KEY, '1'); else localStorage.removeItem(FOLD_KEY); } catch (e) { /* 存不了：這次照樣收起，下次打開會展開 */ }
          return;
        }
        awayOpen(card.cid);
      });
      return el;
    }
    function awaySync() {
      awaySched = false;
      var s = inst.state || {}, cid = s.view === 'chat' && s.who ? idOf(s.who) : '';
      if (awayCard && (awayCard.closed || awayCard.cid !== cid)) { awayRemove(); awayCard = null; }   // 離開聊天室或換人：這一段已經看過了，不再出現
      if (!cid) return;
      awayFetch(cid);
      var c = awayRes[cid], r = c && c.r;
      if (!awayCard && r && r.show && Array.isArray(r.items) && r.items.length && r.since != null) {
        if (awayMem[cid] === r.since || seenRead().m[cid] === r.since) return;
        awayMem[cid] = r.since;
        var C = inst.CH && inst.CH[s.who];
        awayCard = { cid: cid, since: r.since, r: r, name: (C && C.name) || '', mark: seenMark(cid, r.since) };
      }
      if (!awayCard || awayCard.closed) return;
      var room = document.querySelector('.cr-room'), list = document.getElementById('msglist');
      if (!room || !list || list.parentNode !== room) return;
      if (!awayCard.el) { awayStyle(); awayCard.el = awayBuild(awayCard); }
      if (awayCard.el.parentNode !== room || awayCard.el.nextSibling !== list) {
        room.insertBefore(awayCard.el, list);
        window.dispatchEvent(new CustomEvent('yw-away-card', { detail: awayCard.el }));   // 虹幣小籤（os/chat-plus.js）讓到卡片下面，不蓋住收起和關掉
      }
      awayGap();
    }
    function awayLater() { if (awaySched) return; awaySched = true; setTimeout(awaySync, 0); }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      awayLater();
      try {
        var s = inst.state || {}, who = s.who;
        // ---- 快捷鈕：拿掉沒有後端的，「討個紅包」改成真的問 TA ----
        if (v && Array.isArray(v.chips)) {
          v.chips = v.chips.filter(function (c) { return c && !DEAD[c.name]; }).map(function (c) {
            return c.name === '討個紅包' ? Object.assign({}, c, { run: askPacket }) : c;
          });
        }
        if (!who) return v;
        // 還沒對上真的角色（剛打開、名單還在讀）：心情面板照樣不放設計稿的公式心情，只寫讀取中
        var st = idOf(who) ? stateOf(who) : null, pres = st && PRES[st.presence];
        // ---- 名字下面那行：「在線 · 簽名」→「真的狀態 · 簽名」；還沒拿到就只留簽名 ----
        if (v.npc && typeof v.npc.line === 'string' && s.typing !== who && s.together !== who) {
          var C = inst.CH && inst.CH[who], pre = C && C.status ? C.status + ' · ' : '';
          if (pre && v.npc.line.indexOf(pre) === 0) {
            var rest = v.npc.line.slice(pre.length);
            v.npc.line = pres ? pres + ' · ' + rest : rest;
          }
        }
        // ---- 心情面板：TA 現在的情緒（只在角色設定顯示心情時）；月曆是模擬心情（狀態快照）＋你自己記的心情 ----
        if (v.md) {
          var engineOff = !!st && st.enabled === false, hidden = !!st && !engineOff && !st.emoji;
          var on = !!st && !engineOff && !!st.emoji && !!st.label;
          var f = on ? faceOf(st.label) : null;
          if (on && f) {
            v.md = Object.assign({}, v.md, { n: String(st.label), c: f.c, e: f.e, m: f.m, note: '現在' + (pres || '') + '（照 TA 的作息和你們最近的互動）' });
          } else {
            var calm = (inst.MOODS || [])[1] || {};
            v.md = Object.assign({}, v.md, { n: !st ? '讀取中' : engineOff ? '沒有開啟' : '不顯示', c: '#7A88A8', e: calm.e || v.md.e, m: calm.m || v.md.m,
              note: !st ? '正在讀 TA 現在的狀態…' : engineOff ? 'TA 沒有開啟情緒引擎，沒有心情可以顯示。' : 'TA 的角色設定是不顯示心情。' });
          }
          var MS = moodStore(), now = new Date(), y = now.getFullYear(), mo = now.getMonth(), today = now.getDate();
          // 你的紀錄只在心情面板打開時讀（聊天頁重畫很頻繁，不每次都解析整份存檔）
          var mineMonth = MS && s.side ? MS.month(y, mo) : {}, MM = MS ? MS.MOODS : [];
          var mineT = mineMonth[today], myM = mineT && MM[mineT.mood];
          v.md = Object.assign({}, v.md, myM
            ? { my: myM.name, myFill: myM.c, myLine: 'rgba(27,33,64,.35)', myDash: 'none', myMark: 'M18 22.5v1.6M30 22.5v1.6M19.5 29c2.8 2.6 6.2 2.6 9 0', myInk: '#1B2140', myGo: '在心情日曆修改 ›' }
            : { my: '還沒記錄', myGo: '去心情日曆記一筆 ›' });
          if (v.cal && Array.isArray(v.cal.cells)) {
            var sim = on && s.side ? simOf(idOf(who), y, mo) : null, sd = sim && sim.st === 'ok' ? sim.days : {};
            var nm = (inst.CH && inst.CH[who] && inst.CH[who].name) || 'TA';
            v.cal = Object.assign({}, v.cal, {
              title: String(v.cal.title || '') + ' · 模擬心情',
              cells: v.cal.cells.map(function (d) {
                if (!d || !d.day) return d;
                var p = on && d.n <= today ? sd[d.n] : null, r = mineMonth[d.n], rm = r && MM[r.mood];
                return Object.assign({}, d, {
                  aria: String(d.aria || '').split('，')[0] + (p ? '，' + nm + ' 模擬心情：' + p.zh : '') + (rm ? '，你：' + rm.name : ''),
                  his: p ? p.c : 'transparent', hisOp: p ? 1 : 0, mine: rm ? rm.c : 'transparent', mineOp: rm ? 1 : 0
                });
              })
            });
            var selTitle = String(v.cal.selTitle || '').split(' · ')[0];
            var selDay = parseInt((selTitle.match(/(\d+)\s*日/) || [])[1], 10) || today;
            var sp = on && selDay <= today ? sd[selDay] : null, sr = mineMonth[selDay], srm = sr && MM[sr.mood];
            var mineTxt = srm ? '你記的是「' + srm.name + '」。' : '';
            v.cal.selC = sp ? sp.c : '#4E5F86';
            v.cal.selTitle = selTitle + (sp ? ' · ' + nm + '「' + sp.zh + '」' : '');
            v.cal.selNote = selDay > today ? '還沒到這一天。'
              : !st ? '正在讀 TA 現在的狀態…'
              : engineOff ? 'TA 沒有開啟情緒引擎，月曆不上色。' + mineTxt
              : hidden ? 'TA 的角色設定是不顯示心情，月曆不上色。' + mineTxt
              : sp ? '模擬心情：這天最後一次狀態快照（' + hm(sp.at) + '）裡最高的是「' + sp.zh + ' ' + sp.v + '」，只存在這台裝置。' + mineTxt
              : !sim || sim.st === 'loading' ? '正在讀這台裝置存的狀態快照…'
              : sim.st !== 'ok' ? '這台裝置讀不到狀態快照（可能是私密瀏覽，或清除過網站資料）。' + mineTxt
              : '這天沒有 TA 的狀態快照：聊天之後才會記下，只存在這台裝置，保留 90 天。' + mineTxt;
          }
        }
      } catch (e) { /* 出錯就維持原本的畫面 */ }
      return v;
    };
  });
})();
