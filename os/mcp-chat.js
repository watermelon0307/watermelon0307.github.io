/* 聊天 × 萬物互聯（WARMTH OS · 聊天）
   資料卡（點聊天室上面的頭像）多兩列：
     - 「讓 TA 用萬物互聯的工具」開關（每位角色分開，預設開；關掉之後系統提示不列工具，TA 寫了標記也不會執行）
     - 「TA 能用的工具」：現在有幾項、幾項要你確認；點下去打開萬物互聯的「角色權限」，直接選好這位角色
   工具清單、標記解析、確認卡、把結果交給 TA 都在外殼的 mcp-agent.js（top.YWMcpAgent）；權限在 mcp.js（top.WMCP）。
   由 char-plus.js 載入（跟 snoop-chat.js 一樣包一層 renderVals，先後順序不影響）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__mcpChat) return;
  window.__mcpChat = true;

  function A() { try { return window.top && window.top.YWMcpAgent ? window.top.YWMcpAgent : null; } catch (e) { return null; } }
  function M() { try { return window.top && window.top.WMCP ? window.top.WMCP : null; } catch (e) { return null; } }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__mcpc) return;
    inst.__mcpc = true;

    function chOf(who) { var L = inst.__live || null; return L && L.charOf ? L.charOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who, ch = chOf(who), ag = A(), mc = M();
        var on = !!(ch && mc && mc.chatOn(ch.id)), n = ch && ag ? ag.count(ch.id) : { tools: 0, confirm: 0, servers: 0 };
        v.mcpc = {
          has: !!(ch && ag && mc),
          on: String(on),
          sub: on ? '開著：你允許的工具 TA 可以在聊天裡用，要確認的會先跳卡問你' : '關了：TA 在聊天裡不會用任何工具（包括翻記憶、記下來）',
          bg: on ? '#34C759' : 'rgba(255,255,255,.18)', kx: on ? 'translateX(20px)' : 'none',
          toggle: function () {
            if (!ch || !mc) return;
            var next = !mc.chatOn(ch.id);
            if (!mc.setChatOn(ch.id, next)) { flash('無法儲存權限，請檢查本機空間並在重新載入前再次確認'); refresh(); return; }
            flash(next ? '好，' + (ch.name || 'TA') + ' 可以用你允許的工具了' : '關了：' + (ch.name || 'TA') + ' 不會在聊天裡用工具');
            refresh();
          },
          toolSub: !on ? '先打開上面的開關' : n.tools ? '現在 ' + n.tools + ' 項' + (n.confirm ? '（' + n.confirm + ' 項每次要你確認）' : '') + '：點進去一個一個設 L0–L4' : '現在沒有可用的工具：到萬物互聯接上服務、打開「餘溫記憶」',
          go: function () {
            if (!ch) return;
            try { inst.setState({ prof: false }); } catch (e) { /* 略過 */ }
            W.go('Connect.html#roles/' + encodeURIComponent(ch.id));
          }
        };
      } catch (e) { /* 原型模式沒有真資料 */ }
      return v;
    };
    refresh();
  });
})();
