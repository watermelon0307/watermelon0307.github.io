/* 角色加強（WARMTH OS · 聊天）
   - 資料卡（點聊天室上面的頭像）多一個「養成模式」開關：關掉＝通話、視訊、紅包、看手機都直接全開，不計親密度
   - 「新角色」按鈕打開角色創建（Create.html）
   - 角色創建完成後：自動打開跟 TA 的聊天室（Create.html 寫 localStorage「warmth.openConv」）
   需要 adapters.js 的真資料（inst.__live）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__charPlus) return;
  window.__charPlus = true;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__charp) return;
    inst.__charp = true;
    function live() { return inst.__live || null; }
    function charOf(who) { var L = live(); return L && L.charOf ? L.charOf[who] || null : null; }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function growOn(ch) { return !(ch && ch.data && ch.data.growth && ch.data.growth.enabled === false); }

    // ---------- 養成模式 ----------
    var busy = {};
    function setGrow(who) {
      var ch = charOf(who);
      if (!ch || busy[ch.id]) return;
      var was = growOn(ch), next = !was;
      var g = Object.assign({}, (ch.data && ch.data.growth) || {}, { enabled: next });
      busy[ch.id] = true;
      ch.data = Object.assign({}, ch.data || {}, { growth: g });   // 先換開關，存好再對一次
      refresh();
      W.api('/api/characters/' + encodeURIComponent(ch.id), { method: 'PUT', body: { data: { growth: g } } }).then(function (r) {
        if (r && r.data) ch.data = r.data;
        flash(next ? '養成模式開了：關係一階一階往前走，功能跟著解鎖' : '養成模式關了：通話、視訊、紅包都可以直接用');
      }, function (e) {
        ch.data = Object.assign({}, ch.data, { growth: Object.assign({}, g, { enabled: was }) });
        flash(e && e.message ? e.message : '沒有改成功');
      }).then(function () { delete busy[ch.id]; refresh(); });
    }

    // ---------- 新角色 ----------
    function openCreate() { W.go('Create.html'); }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state.who, ch = charOf(who), on = growOn(ch);
        v.grow = {
          has: !!ch, on: String(on),
          sub: on ? '開著：關係慢慢累積，功能一階一階解鎖（打電話不受限制）' : '關了：視訊、紅包、看手機都直接全開',
          bg: on ? '#34C759' : 'rgba(255,255,255,.18)', kx: on ? 'translateX(20px)' : 'none',
          toggle: function () { setGrow(who); },
          chatSet: function () { if (inst.__chatSettings) inst.__chatSettings(who); },
          toGroup: function () { if (!ch) return; try { sessionStorage.setItem('warmth.group.new', ch.id); } catch (er) { /* 略過 */ } inst.setState({ prof: false }); W.go('Group.html'); },
          memory: function () { inst.setState({ prof: false }); if (inst.__openMemory) inst.__openMemory(who); else if (ch) { try { sessionStorage.setItem('warmth.memory.char', ch.id); } catch (er) { /* 略過 */ } W.go('Memory.html'); } },
          chatSub: inst.__chatSub ? inst.__chatSub(who) : 'TA 用哪個模型、回覆風格、記得多少對話'
        };
        v.newChar = openCreate;
      } catch (e) { /* 原型模式沒有真資料 */ }
      return v;
    };
    refresh();

    // ---------- 角色創建完成：打開跟 TA 的聊天室 ----------
    var OPEN_KEY = 'warmth.openConv';
    function pending() {
      var o = null;
      try { o = JSON.parse(localStorage.getItem(OPEN_KEY) || 'null'); } catch (e) { o = null; }
      if (!o || !o.id || Date.now() - (o.t || 0) > 120000) return;
      try { localStorage.removeItem(OPEN_KEY); } catch (e) { /* 略過 */ }
      var L = live();
      var go = function () { if (inst.__openConv && !inst.__openConv(o.id)) flash('聊天室還在準備，稍等一下'); };
      if (L && L.reload) L.reload().then(go, go); else go();
    }
    window.addEventListener('storage', function (e) { if (e.key === OPEN_KEY && e.newValue) setTimeout(pending, 60); });
    document.addEventListener('wos:shown', function () { setTimeout(pending, 60); });
    window.addEventListener('focus', function () { setTimeout(pending, 60); });
    setTimeout(pending, 1200);
  });
})();
