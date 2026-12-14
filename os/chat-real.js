/* 聊天室（os/Main.dc.html）正式模式：把原型留下的假資料、死按鈕換成真的，接不到真資料就不顯示
 * 原型（設計稿）的這幾塊在 WOS.live 時一直照劇本跑：
 * - 輸入框上方的快捷鈕「討個紅包」：只在畫面上塞一句範本台詞＋假紅包，不送出也不存檔
 *   → 改成真的送一句「今天可以給我一個紅包嗎？」給 TA；要不要發、發多少由 TA 決定（後端有真的發紅包工具 wallet_send_red_packet）。
 * - 「把這張換成頭像／換成朋友圈背景／換回之前的頭像／改個暱稱／換個簽名／把那則動態置頂」：正式模式沒有對應的後端，按了只多一則沒送出的泡泡
 *   → 正式模式不顯示（示範模式照舊）。
 * - 名字下面那行每位角色都寫死「在線」→ 換成 TA 照作息算出來的狀態（/api/characters/:id/state 的 presence：有空／忙碌中／休息中）。
 * - 左滑的心情面板：TA 的今日心情用日期公式算、心情小記沿用範本角色的句子、日曆上每一天的心情點也是公式
 *   → 今日心情換成 TA 現在的情緒（同一支 API 的 label），日曆只在今天畫 TA 的點，其他天不編造。
 * 狀態每 5 分鐘最多問一次；後端在頁內，不花模型額度。
 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W) return;
  var DEAD = { '把這張換成頭像': 1, '換成朋友圈背景': 1, '換回之前的頭像': 1, '改個暱稱': 1, '換個簽名': 1, '把那則動態置頂': 1 };
  var PRES = { free: '有空', busy: '忙碌中', asleep: '休息中' };
  var TTL = 5 * 60 * 1000;

  W.adapt('Main', function (inst) {
    if (!W.live || !inst || inst.__chatReal || typeof inst.renderVals !== 'function') return;
    inst.__chatReal = true;
    var cache = {}, inflight = {};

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
        if (!who || !idOf(who)) return v;
        var st = stateOf(who), pres = st && PRES[st.presence];
        // ---- 名字下面那行：「在線 · 簽名」→「真的狀態 · 簽名」；還沒拿到就只留簽名 ----
        if (v.npc && typeof v.npc.line === 'string' && s.typing !== who && s.together !== who) {
          var C = inst.CH && inst.CH[who], pre = C && C.status ? C.status + ' · ' : '';
          if (pre && v.npc.line.indexOf(pre) === 0) {
            var rest = v.npc.line.slice(pre.length);
            v.npc.line = pres ? pres + ' · ' + rest : rest;
          }
        }
        // ---- 心情面板：TA 現在的情緒；日曆其他天不編 ----
        if (v.md) {
          var on = st && st.enabled !== false && st.label;
          var f = on ? faceOf(st.label) : null;
          if (on && f) {
            v.md = Object.assign({}, v.md, { n: String(st.label), c: f.c, e: f.e, m: f.m, note: '現在' + (pres || '') + '（照 TA 的作息和你們最近的互動）' });
          } else {
            var calm = (inst.MOODS || [])[1] || {};
            v.md = Object.assign({}, v.md, { n: st ? '沒有公開' : '讀取中', c: '#7A88A8', e: calm.e || v.md.e, m: calm.m || v.md.m, note: st ? 'TA 的心情設定為不顯示，或還沒有足夠的互動。' : '正在讀 TA 現在的狀態…' });
          }
          if (v.cal && Array.isArray(v.cal.cells)) {
            var today = new Date().getDate();
            v.cal = Object.assign({}, v.cal, {
              cells: v.cal.cells.map(function (d) {
                if (!d || !d.day) return d;
                var isT = d.n === today;
                return Object.assign({}, d, { aria: String(d.aria || '').split('，')[0], his: isT && on ? v.md.c : 'transparent', hisOp: isT && on ? 1 : 0, mine: 'transparent', mineOp: 0 });
              })
            });
            var selTitle = String(v.cal.selTitle || '').split(' · ')[0];
            var selDay = parseInt((selTitle.match(/(\d+)\s*日/) || [])[1], 10) || today;
            if (selDay === today && on) { v.cal.selC = v.md.c; v.cal.selTitle = selTitle + ' · ' + (v.md.him || 'TA') + '「' + v.md.n + '」'; v.cal.selNote = v.md.note; }
            else { v.cal.selC = '#4E5F86'; v.cal.selTitle = selTitle; v.cal.selNote = selDay > today ? '還沒到這一天。' : '這天沒有留下心情紀錄。'; }
          }
        }
      } catch (e) { /* 出錯就維持原本的畫面 */ }
      return v;
    };
  });
})();
