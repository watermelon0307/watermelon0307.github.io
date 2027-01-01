/* 聊天 × 角色代購（WARMTH OS · 聊天）
   資料卡（點聊天室上面的頭像）多兩個開關，每位角色分開：
     - 「讓 TA 幫我代購」（預設開）：你說想要什麼，TA 從餘溫商城幫你挑，你按「買」才扣生活錢包的模擬餘額
     - 「TA 的驚喜代購」（預設開，每天最多問 2 次）：TA 偶爾想買東西送你，一樣要你確認
   確認卡、比對商城、扣款、給 TA 的說明都在外殼的 shop-agent.js（top.YWShopAgent）；這裡只負責開關。
   由 char-plus.js 載入（跟 snoop-chat.js 一樣包一層 renderVals，先後順序不影響）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__shopChat) return;
  window.__shopChat = true;

  function Y() { try { return window.top && window.top.YWShopAgent ? window.top.YWShopAgent : null; } catch (e) { return null; } }
  var ON = '#34C759', OFF = 'rgba(255,255,255,.18)';

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__shopc) return;
    inst.__shopc = true;

    function chOf(who) { var L = inst.__live || null; return L && L.charOf ? L.charOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }

    function toggle(who) {
      var A = Y(), c = chOf(who);
      if (!A) { flash('要從餘溫主畫面打開才能用'); return; }
      if (!c) return;
      var on = !A.perm(c.id);
      A.setPerm(c.id, on);
      flash(on ? '好，你說想要什麼，' + (c.name || 'TA') + ' 會從商城幫你挑（你按「買」才扣生活錢包的模擬餘額）' : '關了：' + (c.name || 'TA') + ' 不會幫你代購');
      refresh();
    }
    function toggleS(who) {
      var A = Y(), c = chOf(who);
      if (!A || !c) return;
      if (!A.perm(c.id)) { flash('先打開「讓 TA 幫我代購」'); return; }
      var on = !A.surprisePerm(c.id);
      A.setSurprise(c.id, on);
      flash(on ? '開了：' + (c.name || 'TA') + ' 偶爾會想買東西送你，一天最多問 ' + A.SURPRISE_MAX + ' 次' : '關了：' + (c.name || 'TA') + ' 不會主動問你要不要買');
      refresh();
    }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who, ch = chOf(who), A = Y();
        var on = !!(A && ch && A.perm(ch.id)), son = !!(on && A.surprisePerm(ch.id));
        var left = A && ch ? Math.max(0, A.SURPRISE_MAX - A.askedToday(ch.id)) : 0;
        v.shop = {
          has: !!(ch && A),
          toggle: function () { toggle(who); },
          on: String(on),
          sub: on ? '開著：你說想要什麼，TA 從餘溫商城幫你挑，跳出確認卡，你按「買」才扣生活錢包的模擬餘額' : '關了：TA 不會幫你代購，也看不到你的模擬元大概有多少',
          bg: on ? ON : OFF, kx: on ? 'translateX(20px)' : 'none',
          stoggle: function () { toggleS(who); },
          son: String(son),
          ssub: !on ? '要先打開上面的「讓 TA 幫我代購」' : son ? '開著：TA 偶爾想買東西送你，一樣要你確認；今天還能問 ' + left + ' 次' : '關了：TA 不會主動問你要不要買東西',
          sbg: son ? ON : OFF, skx: son ? 'translateX(20px)' : 'none'
        };
      } catch (e) { /* 原型模式沒有真資料 */ }
      return v;
    };
    refresh();
  });
})();
