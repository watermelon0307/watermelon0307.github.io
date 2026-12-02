/* 「這台手機」頁（App 線底座的最小版本；pwa 會重新設計版面與文案）
   顯示：這台裝置能做什麼（top.YWDevice.capabilities()）、每一項隱私開關與「全部暫停」、TA 讀過什麼（近 7 天）。 */
(function () {
  'use strict';
  var W = window.WOS;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var esc = function (v) { return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var D = function () { try { return window.top.YWDevice || null; } catch (e) { return null; } };
  var LV = { yes: '能用', setup: '要先設定', partial: '部分', planned: '之後', unknown: '沒驗證', no: '做不到' };
  var ORDER = { yes: 0, setup: 1, partial: 2, planned: 3, unknown: 4, no: 5 };
  var WHERE = { 'ios-web': 'iPhone／iPad 的網頁版', 'ios-native': 'iPhone App 版', 'android-web': 'Android 的網頁版', 'android-native': 'Android App 版', 'harmony-web': '鴻蒙的網頁版', 'desktop-web': '電腦的網頁版' };
  var toastT = 0;
  function toast(t) { var el = $('#toast'); el.textContent = t; el.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, 2600); }
  function sec(t) { return '<h3 class="sec">' + esc(t) + '<b></b></h3>'; }
  function when(ts) { var d = new Date(ts), p = function (n) { return ('0' + n).slice(-2); }; return (d.getMonth() + 1) + '/' + d.getDate() + ' ' + p(d.getHours()) + ':' + p(d.getMinutes()); }

  function render() {
    var dev = D(), m = $('#main');
    if (!dev) { m.innerHTML = '<div class="gc empty" style="margin-top:90px">請從 WARMTH OS 的設定打開這一頁。</div>'; return; }
    dev.capabilities().then(function (caps) {
      var info = dev.info, P = dev.privacy, h = '';
      var where = WHERE[info.platform] || '這台裝置';
      h += '<section class="dhero"><h2>' + esc(where) + '</h2><p>網頁版控制不了手機本身；下面每一項都照實寫這台做不做得到、要妳先開什麼。讀東西的功能預設都關著，打開了才會做。</p></section>';
      var list = Object.keys(caps).map(function (k) { return caps[k]; }).sort(function (a, b) { return ORDER[a.level] - ORDER[b.level]; });
      h += sec('能做的事') + '<div class="gc">';
      list.forEach(function (c) {
        var sub = c.level === 'no' ? (c.note || '') : [c.how, c.note].filter(Boolean).join('。');
        h += '<div class="dcap"><span class="dn"><b>' + esc(c.name) + '</b>' + (sub ? '<small class="' + (c.level === 'no' ? 'no' : '') + '">' + esc(sub) + '</small>' : '') + '</span><span class="lv ' + esc(c.level) + '">' + esc(LV[c.level] || c.level) + '</span></div>';
      });
      h += '</div>';
      h += sec('讓 TA 做的事') + '<div class="gc">';
      h += '<label class="dsw"><span><b>全部暫停</b><small>一鍵停掉下面每一項，正在做的也會停</small></span><input type="checkbox" class="sw" data-pause' + (P.paused ? ' checked' : '') + '></label>';
      P.features.forEach(function (f) {
        var c = caps[f];
        if (!c || c.level === 'no') return;
        h += '<label class="dsw"><span><b>' + esc(c.name) + '</b></span><input type="checkbox" class="sw" data-feat="' + esc(f) + '"' + (P.chosen(f) ? ' checked' : '') + (P.paused ? ' disabled' : '') + '></label>';
      });
      h += '</div>';
      var log = P.entries();
      h += sec('TA 讀過什麼') + '<div class="gc">';
      if (!log.length) h += '<p class="dlog" style="padding:14px 16px;margin:0;font-size:13px;color:var(--dim)">近 7 天沒有。</p>';
      else h += '<ul class="dlog">' + log.slice(0, 50).map(function (e) { return '<li><time>' + when(e.at) + (e.byName ? '　' + esc(e.byName) : '') + '</time>' + esc(e.what) + (e.preview ? '：' + esc(e.preview) : '') + '</li>'; }).join('') + '</ul>';
      h += '</div><div class="dfoot"><button type="button" class="btn" data-clear>清除紀錄</button></div>';
      m.innerHTML = h;
    });
  }

  document.addEventListener('click', function (e) {
    var t = e.target.closest && e.target.closest('button');
    if (!t) return;
    if (t.getAttribute('data-act') === 'back') { W.back(); return; }
    if (t.hasAttribute('data-clear')) { var dev = D(); if (dev) { dev.privacy.clear(); toast('紀錄清掉了'); render(); } }
  });
  document.addEventListener('change', function (e) {
    var t = e.target, dev = D();
    if (!dev || !t || t.type !== 'checkbox') return;
    if (t.hasAttribute('data-pause')) { dev.privacy.pauseAll(t.checked); toast(t.checked ? '全部暫停了' : '恢復了'); render(); return; }
    var f = t.getAttribute('data-feat');
    if (f) { dev.privacy.set(f, t.checked); }
  });
  render();
})();
