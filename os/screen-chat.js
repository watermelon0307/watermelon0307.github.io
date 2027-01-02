/* 聊天 × 螢幕感知（WARMTH OS · 聊天）
   在聊天室的加號面板加一格「給 TA 看畫面」：按下去由外殼的 YWScreen（yw-screen.js）打開面板——
   App 版開始讓 TA 看你的螢幕、網頁版選一張截圖——辨識畫面上的字，再用原本的圖片訊息流程傳給這位 TA。
   畫面與傳送都在外殼（top）處理，這裡只負責入口；外殼沒有 YWNative（單獨打開設計稿）時不加入口。
   由 adapters.js 在聊天頁按需載入（跟 chat-plus.js 一樣包一層 renderVals，先後順序不影響）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__xpScreen) return;
  window.__xpScreen = true;

  function topWin() { try { return window.top && window.top.YWNative ? window.top : null; } catch (e) { return null; } }
  var ICON = 'M7 2.8h10a1.8 1.8 0 0 1 1.8 1.8v14.8a1.8 1.8 0 0 1-1.8 1.8H7a1.8 1.8 0 0 1-1.8-1.8V4.6A1.8 1.8 0 0 1 7 2.8zM10.2 18.2h3.6M8.6 10.2s1.4-2.3 3.4-2.3 3.4 2.3 3.4 2.3-1.4 2.3-3.4 2.3-3.4-2.3-3.4-2.3z';

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xpScr) return;
    if (!topWin()) return;
    inst.__xpScr = true;

    function live() { return inst.__live || null; }
    function chOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }

    function open(who) {
      var T = topWin(), c = chOf(who), conv = convOf(who);
      if (!T) { flash('請從 WARMTH OS 主畫面打開完整 App'); return; }
      if (!conv) { flash('這段聊天還沒有接上'); return; }
      try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ }
      T.YWNative.screen().then(function (S) {
        return S.openShare({ characterId: c && c.id, conversationId: conv.id, manual: conv.settings?.burst === 'manual', name: (c && c.name) || 'TA' });
      }).catch(function (e) { flash((e && e.message) || '螢幕感知打不開'); });
    }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who;
        if (v && Array.isArray(v.tools) && chOf(who) && !v.tools.some(function (o) { return o && o.__scr; })) {
          var item = { __scr: true, n: '給 TA 看畫面', icon: ICON, bg: 'rgba(127,227,189,.16)', ic: '#7FE3BD', run: function () { open(who); }, btn: true, link: false, href: '' };
          var at = -1;
          v.tools.forEach(function (o, i) { if (o && (o.n === '拍照' || o.n === '照片')) at = Math.max(at, i); });
          v.tools = v.tools.slice();
          v.tools.splice(at >= 0 ? at + 1 : v.tools.length, 0, item);
        }
      } catch (e) { console.warn('[screen-chat]', e); }
      return v;
    };
    try { inst.setState({}); } catch (e) { /* 略過 */ }
  });
})();
