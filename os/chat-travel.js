/* 聊天 × 旅行（WARMTH OS · 聊天）
   加號面板「位置」：傳一行地名給 TA。可以挑最近的行跡、當場定位一次，或自己打字；送出前選城市／街區／門牌，看得到真的會送出的那行字。
   只送文字，不送座標。定位只在按下去的那一次，記不記進行跡由使用者勾。由 adapters.js 在聊天頁載入；行跡（travel-steps.js）打開面板才載。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__xpTravel) return;
  window.__xpTravel = true;
  var PIN = 'M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21zM12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__xpTv) return;
    inst.__xpTv = true;
    var st = null;
    function api() { return inst.__xmApi || null; }
    function convOf(who) { var L = inst.__live; return L && L.convOf ? L.convOf[who] || null : null; }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else if (W.toast) W.toast(t); }

    function open(who) {
      var cv = convOf(who);
      if (!api()) return flash('面板還在準備，再按一次');
      if (!cv || !cv.id) return flash('這段聊天還沒有接上');
      try { inst.setState({ sheet: '' }); } catch (e) { /* 略過 */ }
      (window.YWSteps ? Promise.resolve() : W.loadScript('travel-steps.js')).then(function () {
        if (!window.YWSteps) throw new Error('');
        var r = YWSteps.recent().slice().reverse();
        st = { cv: cv.id, recent: r, step: r[0] || null, lv: '', geo: null, busy: false, err: '', note: '', keep: true };
        pick(); draw();
      }).catch(function () { flash('位置面板沒有載入，檢查網路後再試'); });
    }
    function has(k) { return !!(st.step && st.step[k]); }
    function pick() { if (!st.lv || !has(st.lv)) st.lv = ['city', 'area', 'door'].filter(has)[0] || 'city'; }
    function text() { return st.step ? YWSteps.label(st.step, st.lv) : ''; }

    function html() {
      var A = api(), e = A.esc, s = st.step || {}, h = '<div class="xm-peek"><b>傳位置</b><p>只傳下面這行字，沒有座標。</p></div>';
      h += '<div class="xm-chips" role="group" aria-label="最近的行跡">' + st.recent.map(function (x, i) {
        return '<button type="button" class="xm-chip" data-xm="step" data-i="' + i + '" aria-pressed="' + (st.step === x) + '" style="min-height:42px">' + e(YWSteps.label(x, 'area') || '還沒填地名') + '　' + e(YWSteps.stamp(x.at)) + '</button>';
      }).join('') + '<button type="button" class="xm-chip" data-xm="here" ' + (st.busy ? 'disabled' : '') + ' style="min-height:42px">' + (st.busy ? '定位中…' : '定位一次') + '</button></div>';
      if (st.geo) h += '<p class="xm-note">' + e(st.geo) + '</p>';
      if (st.err) h += '<p class="xm-note" role="alert" style="color:var(--wk-warn,#FFB3C1)">' + e(st.err) + '</p>';
      h += [['city', '城市', 30, '例如：台北'], ['area', '街區', 40, '可以不填'], ['door', '門牌或店名', 60, '可以不填']].map(function (f) {
        return '<label class="xm-fld"><span>' + f[1] + '</span><input data-f="' + f[0] + '" maxlength="' + f[2] + '" autocomplete="off" placeholder="' + f[3] + '" value="' + e(s[f[0]] || '') + '"></label>';
      }).join('');
      h += '<label class="xm-fld"><span>想附一句話</span><input data-f="say" maxlength="120" autocomplete="off" placeholder="可以不填" value="' + e(st.note) + '"></label>';
      h += '<div class="xm-chips" role="radiogroup" aria-label="傳多細" style="margin-top:14px">' + YWSteps.LV.map(function (k) { return '<button type="button" class="xm-chip" role="radio" data-xm="lv" data-k="' + k + '" aria-checked="' + (st.lv === k) + '" aria-pressed="' + (st.lv === k) + '" style="min-height:42px;flex:1" ' + (has(k) ? '' : 'disabled') + '>' + YWSteps.LVN[k] + '</button>'; }).join('') + '</div>';
      if (s.fresh) h += '<div class="xm-chips" style="margin-top:8px"><button type="button" class="xm-chip" data-xm="keep" aria-pressed="' + st.keep + '" style="min-height:42px">' + (st.keep ? '會' : '不') + '記進行跡（只存這台裝置）</button></div>';
      return h + '<p class="xm-note" data-out style="font-size:14px;font-weight:700;color:var(--wk-ink,#EAF1FF);overflow-wrap:anywhere"></p><div class="xm-row"><button type="button" class="xm-btn" data-xm="close">取消</button><button type="button" class="xm-btn p" data-xm="send">傳給 TA</button></div>';
    }
    function out(el) {
      var t = text(), o = el.querySelector('[data-out]'), b = el.querySelector('[data-xm="send"]');
      o.textContent = t ? '會傳出去的字：' + t : '先填一個地名。'; b.disabled = !t || st.sending; b.style.opacity = b.disabled ? .45 : 1;
      el.querySelectorAll('[data-xm="lv"]').forEach(function (x) { var k = x.getAttribute('data-k'), on = st.lv === k; x.disabled = !has(k); x.style.opacity = x.disabled ? .4 : 1; x.setAttribute('aria-pressed', on); x.setAttribute('aria-checked', on); });
    }
    function draw() {
      var A = api(), old = A.sheet && A.sheet(), top = old && old.querySelector('.xm-card') ? old.querySelector('.xm-card').scrollTop : 0;
      var el = A.openSheet(html(), '傳位置', act);
      el.querySelector('.xm-card').scrollTop = top;
      el.addEventListener('input', function (e) {
        var f = e.target.getAttribute('data-f'); if (!f) return;
        if (f === 'say') { st.note = e.target.value; return; }
        if (!st.step || !st.step.fresh) { var o = st.step || {}; st.step = { city: o.city || '', area: o.area || '', door: o.door || '' }; el.querySelectorAll('[data-xm="step"]').forEach(function (x) { x.setAttribute('aria-pressed', 'false'); }); }   // 改字只影響這次傳的，不改行跡
        st.step[f] = YWSteps.cut(e.target.value, 60); pick(); out(el);
      });
      out(el);
    }
    function act(k, b) {
      if (k === 'step') { st.step = st.recent[+b.getAttribute('data-i')]; st.lv = ''; st.geo = null; st.err = ''; pick(); draw(); }
      else if (k === 'lv') { st.lv = b.getAttribute('data-k'); out(api().sheet()); }
      else if (k === 'keep') { st.keep = !st.keep; draw(); }
      else if (k === 'here') here();
      else if (k === 'send') send();
    }
    function here() {
      var me = st; st.busy = true; st.err = ''; draw();
      YWSteps.locate().then(function (p) {
        return import(new URL('travel/geo.mjs', document.baseURI).href).then(function (g) { return g.places().then(function (l) { return g.nearest(l, p, 60); }); }).catch(function () { return null; }).then(function (c) {
          if (st !== me || !api().sheet()) return;
          var city = c && c.place.zh || '';
          st.busy = false; st.step = { fresh: true, city: city, area: '', door: '', geo: p, iso: c && c.place.iso || '' }; st.lv = ''; pick();
          st.geo = city ? '定位到了，離「' + city + '」最近。街區和門牌要自己填。' : '定位到了，但附近沒有認得的城市，地名要自己填。'; draw();
        });
      }).catch(function (e) { if (st !== me) return; st.busy = false; st.err = (e && e.message) || '這次沒有定位到。'; if (api().sheet()) draw(); });
    }
    function send() {
      var me = st, s = st.step, t = text(); if (!t || st.sending) return;
      st.sending = true; st.err = ''; out(api().sheet());
      W.api('/api/conversations/' + encodeURIComponent(st.cv) + '/action', { body: { type: 'location', place: t, note: st.note.trim() } }).then(function () {
        if (s.fresh && me.keep && s.geo) try { YWSteps.put({ id: 's' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: s.geo.at, lat: s.geo.lat, lng: s.geo.lng, acc: s.geo.acc, city: s.city, area: s.area, door: s.door, iso: s.iso }); } catch (e) { flash('傳出去了，但這台裝置空間不夠，沒有記進行跡'); }
        if (st === me) api().closeSheet();
      }).catch(function (e) { if (st !== me) return; st.sending = false; st.err = (e && e.data && e.data.error) || '沒有傳出去，等一下再試。'; if (api().sheet()) draw(); });
    }

    var orig = inst.renderVals;
    inst.renderVals = function () {
      var v = orig.apply(this, arguments);
      try {
        var who = inst.state && inst.state.who;
        if (v && Array.isArray(v.tools) && convOf(who) && !v.tools.some(function (o) { return o && o.__tv; }))
          v.tools = v.tools.concat([{ __tv: true, n: '位置', icon: PIN, bg: 'rgba(127,205,227,.18)', ic: '#7FCDE3', run: function () { open(who); }, btn: true, link: false, href: '' }]);
      } catch (e) { console.warn('[chat-travel]', e); }
      return v;
    };
    try { inst.setState({}); } catch (e) { /* 略過 */ }
  });
})();
