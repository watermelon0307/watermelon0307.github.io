/* 聊天 × 雙向查手機（WARMTH OS · 聊天）
   - 資料卡（點聊天室上面的頭像）：「看 TA 的手機」（打開 TaPhone.html）、「把手機給 TA 看」、「允許 TA 主動要求查崗」開關（每位角色分開，預設關）
   - 加號面板多一格「把手機給 TA 看」
   給 TA 看的卡片、要給哪些、送給 TA 的摘要都在外殼的 snoop.js（top.YWSnoop）；這裡只負責入口。
   由 char-plus.js 載入（跟 chat-plus.js 一樣包一層 renderVals，先後順序不影響）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__snoopChat) return;
  window.__snoopChat = true;

  function Y() { try { return window.top && window.top.YWSnoop ? window.top.YWSnoop : null; } catch (e) { return null; } }
  var ICON = 'M8 3.5h8a2 2 0 0 1 2 2v13a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-13a2 2 0 0 1 2-2zM10.4 5.9h3.2M9 12.5l2 2 4-4.5';

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__snoopc) return;
    inst.__snoopc = true;

    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }

    function peek(who) {
      var c = chOf(who);
      if (!c) return;
      try { sessionStorage.setItem('warmth.taphone.char', String(c.id)); } catch (e) { /* 略過 */ }
      try { inst.setState({ prof: false }); } catch (e) { /* 略過 */ }
      W.go('TaPhone.html?c=' + encodeURIComponent(c.id));
    }
    function give(who) {
      var T = Y(), c = chOf(who), cv = convOf(who);
      if (!T) { flash('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (!c) return;
      try { inst.setState({ prof: false, sheet: '' }); } catch (e) { /* 略過 */ }
      T.open({ charId: c.id, convId: cv && cv.id, by: 'user' });
    }
    function toggle(who) {
      var T = Y(), c = chOf(who);
      if (!T || !c) return;
      var on = !T.allowAsk(c.id);
      T.setAllowAsk(c.id, on);
      flash(on ? '開了：TA 在意時可以開口要看你的手機' : '關了：TA 不會主動要看你的手機');
      refresh();
    }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who, ch = chOf(who), T = Y(), on = !!(T && ch && T.allowAsk(ch.id));
        v.snoop = {
          has: !!(ch && T),
          peek: function () { peek(who); },
          peekSub: '行事曆、日程、動態、相冊、音樂、聊天記錄、今天去過哪裡（照你們的關係解鎖）',
          give: function () { give(who); },
          toggle: function () { toggle(who); },
          on: String(on),
          sub: on ? '開著：TA 在意的時候會開口要看，給不給、給哪些都由你決定' : '關著（預設）：TA 不會主動要求看你的手機',
          bg: on ? '#34C759' : 'rgba(255,255,255,.18)', kx: on ? 'translateX(20px)' : 'none'
        };
        // 加號面板：「把手機給 TA 看」
        if (T && ch && v && Array.isArray(v.tools) && !v.tools.some(function (o) { return o && o.__snoop; })) {
          v.tools = v.tools.concat([{ __snoop: true, n: '把手機給 TA 看', icon: ICON, bg: 'rgba(255,201,224,.16)', ic: '#FFC9E0', run: function () { give(who); }, btn: true, link: false, href: '' }]);
        }
      } catch (e) { /* 原型模式沒有真資料 */ }
      return v;
    };
    refresh();
  });
})();
