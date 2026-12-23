/* 把裝備的頭像框戴到頁面上的頭像：在頭像上面疊一張畫布，畫布裡連頭像一起重畫（裁成頭像框的形狀），
   所以愛心、星形這些框也會剛好包住頭像，翅膀、光環這些後景裝飾也真的在頭像後面。
   清單裡的小頭像只畫一張靜態圖；個人頁的大頭像才會動，捲出畫面就停。裝備存在 localStorage warmth.frames.equip。 */
(function () {
  'use strict';
  var FK = window.FrameKit; if (!FK || window.FrameWear) return;
  var FW = window.FrameWear = {};
  // 戴上框之後原本的頭像藏起來（畫布裡已經連頭像一起畫好、裁成框的形狀）
  var st = document.createElement('style');
  st.textContent = '.fw-on{background:transparent!important;box-shadow:none!important;color:transparent!important;border-color:transparent!important;overflow:visible!important;backdrop-filter:none!important;-webkit-backdrop-filter:none!important}.fw-on::before,.fw-on::after{display:none!important}.fw-on>img,.fw-on>.in{visibility:hidden!important}.fw-on>.fw-ov{visibility:visible}.fw-on>.on{z-index:3}';
  (document.head || document.documentElement).appendChild(st);
  function cfgFor(who) { var e = FK.equipped(); return who === 'me' ? e.me || null : (e.chars && e.chars[who]) || null; }
  FW.has = function () { var e = FK.equipped(); return !!(e.me || (e.chars && Object.keys(e.chars).length)); };
  function dark(q) {
    var x = document.createElement('canvas').getContext('2d'); x.fillStyle = q || '#fff'; x.fillRect(0, 0, 1, 1);
    var d = x.getImageData(0, 0, 1, 1).data; return d[0] * .3 + d[1] * .59 + d[2] * .11 < 128;
  }
  function letterAvatar(el) {
    el = el.querySelector(':scope > .in') || el;
    var cs = getComputedStyle(el), c = document.createElement('canvas'); c.width = c.height = 192; var x = c.getContext('2d');
    var bg = cs.backgroundImage && cs.backgroundImage !== 'none' ? null : cs.backgroundColor;
    if (bg && bg !== 'rgba(0, 0, 0, 0)' && bg !== 'transparent') x.fillStyle = bg; else {
      // 漸層底：用它自己不透明的頭尾兩色；都是半透明的就看字色墊淺底或深底，字才讀得到
      var own = (String(cs.backgroundImage).match(/(?:rgba?|color)\([^()]*\)/g) || []).filter(function (q) { var al = /^rgba|\//.test(q) ? parseFloat(q.split(/[,\/]/).pop()) : 1; return al > .9; });
      if (!own.length) own = dark(cs.color) ? ['#F8F9FB', '#DFE3EA'] : ['#6B5A8A', '#30264A'];
      var g = x.createLinearGradient(0, 0, 192, 192); g.addColorStop(0, own[0]); g.addColorStop(1, own[own.length - 1]); x.fillStyle = g;
    }
    x.fillRect(0, 0, 192, 192);
    var t = (el.textContent || '').trim(); t = Array.from(t)[0] || '';
    if (t) { x.fillStyle = cs.color || '#fff'; x.font = '700 92px ' + (cs.fontFamily || 'sans-serif'); x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t, 96, 102); }
    return c.toDataURL('image/png');
  }
  // el：頭像元素（圓形）；who：'me' 或角色 id；opt：{ src: 頭像圖片網址, live: 會動 }
  FW.apply = function (el, who, opt) {
    opt = opt || {};
    var c = who ? cfgFor(who) : null, old = el.__fw;
    if (!c) { if (old) { old.box.remove(); if (old.m) old.m.destroy(); el.__fw = null; el.classList.remove('fw-on'); el.style.overflow = ''; } return; }
    var D = el.offsetWidth; if (!D) return;
    var av = opt.src || el.__fwAv || (el.__fwAv = letterAvatar(el));
    var key = JSON.stringify(c) + '|' + (opt.src || '') + '|' + D + '|' + !!opt.live;
    if (old && old.key === key && old.box.isConnected) return;
    if (old) { old.box.remove(); if (old.m) old.m.destroy(); }
    var R = c.shape.R, w = c.shape.w, size = Math.round(D * 512 / (2 * (R - w * 0.5)));
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.style.overflow = 'visible'; el.classList.add('fw-on');
    var box = document.createElement('span');
    box.className = 'fw-ov'; box.setAttribute('aria-hidden', 'true');
    box.style.cssText = 'position:absolute;left:50%;top:50%;width:' + size + 'px;height:' + size + 'px;margin:' + (-size / 2) + 'px 0 0 ' + (-size / 2) + 'px;pointer-events:none;z-index:2;display:block';
    el.appendChild(box);
    var m = FK.mount(box, c, { avatar: av, interactive: false, once: !opt.live, still: !opt.live, maxPx: opt.live ? 520 : 260, dprCap: 2 });
    el.__fw = { key: key, box: box, m: m };
  };
  FW.clear = function (el) { FW.apply(el, null); };
})();
