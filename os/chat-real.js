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

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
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
