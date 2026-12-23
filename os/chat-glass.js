/* 液態（liquid）的玻璃（WARMTH OS · 一對一聊天）
   只在 html[data-chat-style="liquid"] 時動作：讓每一顆泡泡像一片水，看得到「它後面那一塊」背景的模糊影子。
   - 不用 backdrop-filter（訊息一多會掉幀）：背景另外準備一張很小的模糊圖，每顆看得見的泡泡把它當底，用 --gx／--gy 對到自己後面的位置。
     位置在訊息增減時量一次、捲動時只做加減法；整整 3px 才寫一次；手機跟不上就改成停下來再對齊。
   - 使用者換了桌布：在這台裝置上把桌布縮小、柔化成一張約 160px 的小圖（blob），換桌布或離開就釋放。跨網域讀不到的圖退回半透明白膜。
   - 低階機、減少透明度、角色固定主題：不動作，泡泡用樣式裡的半透明膜。
   - 頂端兩個人並排的頭像與未讀數也在這裡補（都是真的資料；沒有未讀就不顯示）。
   換到別的排版時，屬性、變數、監聽、blob 全部拿掉。樣式在 os/chat-styles/liquid.css。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__liquidGlass) return;
  window.__liquidGlass = true;
  var R = document.documentElement, ID = 'liquid', STEP = 3;
  var SEL = '.xp-bub, .xp-voice, .cr-tybub, .xp-card, .ysg, .xc-card, .xw-card, .xt-hd, .xt-body';

  function lite() {
    try { if (R.classList.contains('wk-lite') || localStorage.getItem('warmth.lowpower') === '1') return true; } catch (e) { /* 略過 */ }
    try { return !!(window.matchMedia && matchMedia('(prefers-reduced-transparency: reduce)').matches); } catch (e) { return false; }
  }
  function on() { return R.getAttribute('data-chat-style') === ID; }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__liquidGlass) return;
    inst.__liquidGlass = true;
    var room = null, list = null, mo = null, ro = null, raf = 0, items = [], stale = true, height = 0, box = null, me = null;
    var wall = { key: '', url: '', ar: 0, ok: false, grad: false }, slow = false, frames = 0, spent = 0, prev = 0, rest = 0, busy = false;

    function set(k, v) { if (R.style.getPropertyValue(k) !== v) R.style.setProperty(k, v); }
    function freeWall() { if (wall.url && /^blob:/.test(wall.url)) URL.revokeObjectURL(wall.url); wall = { key: '', url: '', ar: 0, ok: false, grad: false }; }
    function clear() {
      if (raf) cancelAnimationFrame(raf); raf = 0; clearTimeout(rest);
      if (mo) mo.disconnect(); if (ro) ro.disconnect(); mo = ro = null;
      if (list) list.removeEventListener('scroll', scrolled);
      items.forEach(function (o) { o.el.style.removeProperty('--gx'); o.el.style.removeProperty('--gy'); });
      if (room) { var w = room.querySelector('.cr-who'), b = room.querySelector('.cr-back'); if (w) w.removeAttribute('data-me'); if (b) b.removeAttribute('data-n'); }
      ['--lg-me', '--lg-mei', '--l-wb', '--gw', '--gh', '--gox', '--goy'].forEach(function (k) { R.style.removeProperty(k); });
      R.removeAttribute('data-lg'); freeWall(); items = []; room = list = box = null; stale = true; height = 0; slow = false; frames = spent = prev = 0;
    }

    // 使用者的桌布：聊天室裡第一層有濾鏡、而且看得見的那一片
    function wallLayer() {
      var k = room.children, i, s;
      for (i = 0; i < k.length && i < 6; i++) { s = k[i].style; if (k[i].getAttribute('aria-hidden') === 'true' && s && s.filter && s.opacity === '1') return k[i]; }
      return null;
    }
    // 一次縮一半，縮到很小再放回來：等於柔化，不需要濾鏡（舊的 Safari 畫布沒有）
    function soften(img, night) {
      var iw = img.naturalWidth, ih = img.naturalHeight, w = 160, h = Math.max(1, Math.round(w * ih / iw)), k = Math.max(1, Math.max(w, h) / 420);
      w = Math.round(w / k); h = Math.round(h / k);
      function cv(a, b) { var c = document.createElement('canvas'); c.width = Math.max(1, a); c.height = Math.max(1, b); var x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; return [c, x]; }
      var a = cv(w, h), cw = w, ch = h; a[1].drawImage(img, 0, 0, w, h);
      while (cw > 22) { var nw = Math.round(cw / 2), nh = Math.max(1, Math.round(ch / 2)), b = cv(nw, nh); b[1].drawImage(a[0], 0, 0, nw, nh); a[0].width = 0; a = b; cw = nw; ch = nh; }
      while (cw < w) { var mw = Math.min(w, cw * 2), mh = Math.min(h, ch * 2), d = cv(mw, mh); d[1].drawImage(a[0], 0, 0, mw, mh); a[0].width = 0; a = d; cw = mw; ch = mh; if (mw === w) break; }
      a[1].fillStyle = night ? 'rgba(6,8,13,.64)' : 'rgba(255,255,255,.62)'; a[1].fillRect(0, 0, a[0].width, a[0].height);   // 不管桌布多亮多暗，字都看得清楚
      return a[0];
    }
    function setWall(l) {
      var cs = l ? getComputedStyle(l) : null, img = cs ? cs.backgroundImage : '', night = R.classList.contains('wk-night'), key = l ? (night ? 'n' : 'd') + img : '';
      if (key === wall.key) return;
      freeWall(); wall.key = key;
      if (!key) return;
      var m = /^url\("?((?:[^"\\]|\\.)*?)"?\)$/.exec(img);
      if (!m) { if (/^(?:linear|radial|conic)-gradient\((?:[^()]|\([^()]*\))*\)$/.test(img)) { wall.url = img; wall.grad = wall.ok = true; } return; }   // 單層漸層直接用；疊好幾層的退回半透明膜
      var im = new Image(); if (/^https?:/.test(m[1]) && m[1].indexOf(location.origin) !== 0) im.crossOrigin = 'anonymous';
      im.onload = function () {
        if (wall.key !== key || !on()) return;
        try { var ar = im.naturalWidth / im.naturalHeight, c = soften(im, night); c.toBlob(function (b) { c.width = 0; if (!b || wall.key !== key || !on()) return; wall.url = URL.createObjectURL(b); wall.ar = ar; wall.ok = true; later(); }, 'image/jpeg', .82); } catch (e) { /* 讀不到像素：維持半透明膜 */ }
        im.onload = null;
      };
      im.src = m[1];
    }

    function place() {   // 背景實際畫在哪裡（跟 background: center / cover 同一個算法）
      var w = room.clientWidth, h = room.clientHeight, l = wallLayer(), ar, z = 1; if (!w || !h) return false;
      setWall(l);
      if (l) {
        if (!wall.ok) return false;
        set('--l-wb', wall.grad ? wall.url : 'url("' + wall.url + '")');
        var t = /matrix\(([\d.]+)/.exec(getComputedStyle(l).transform); z = t ? parseFloat(t[1]) || 1 : 1; ar = wall.grad ? w / h : wall.ar;
      } else { R.style.removeProperty('--l-wb'); ar = parseFloat(getComputedStyle(room).getPropertyValue('--l-ar')) || .4643; }
      var bw = Math.max(w, h * ar), bh = bw / ar; bw *= z; bh *= z;
      box = { x: Math.round((w - bw) / 2), y: Math.round((h - bh) / 2), h: h };
      set('--gw', Math.round(bw) + 'px'); set('--gh', Math.round(bh) + 'px'); set('--gox', box.x + 'px'); set('--goy', box.y + 'px');
      return true;
    }
    function measure() {   // iPad 會整頁放大（zoom）：量到的是放大後的像素，除回來才跟捲動距離、背景同一個單位
      var r = room.getBoundingClientRect(), k = r.width / room.offsetWidth || 1, top = list.scrollTop, old = new Map(); items.forEach(function (o) { old.set(o.el, o); });
      items = Array.prototype.map.call(list.querySelectorAll(SEL), function (el) { var b = el.getBoundingClientRect(), o = old.get(el) || {}; return { el: el, x: (b.left - r.left) / k, y: (b.top - r.top) / k + top, h: b.height / k, px: o.px, py: o.py }; }).filter(function (o) { return o.h > 0; });
      height = list.scrollHeight; stale = false;
    }
    function paint() {
      var top = list.scrollTop, i, o, y, px, py;
      for (i = 0; i < items.length; i++) {
        o = items[i]; y = o.y - top; if (y > box.h + 60 || y + o.h < -60) continue;
        px = Math.round(box.x - o.x); py = Math.round(box.y - y);
        if (o.px === px && o.py !== undefined && Math.abs(o.py - py) < STEP && o.el.style.getPropertyValue('--gx')) continue;
        o.px = px; o.py = py; o.el.style.setProperty('--gx', px + 'px'); o.el.style.setProperty('--gy', py + 'px');
      }
    }
    function people() {
      var w = room.querySelector('.cr-who'), b = room.querySelector('.cr-back'), n = 0, s = inst.state, u = (s && s.unread) || {};
      if (w && me) { if (w.getAttribute('data-me') !== me.mark) w.setAttribute('data-me', me.mark); set('--lg-me', me.bg); set('--lg-mei', me.ink); }
      (inst.ORDER || Object.keys(u)).forEach(function (k) { if (k !== s.who) n += u[k] || 0; });
      if (b) { var t = n > 99 ? '99+' : n ? String(n) : ''; if (t) { if (b.getAttribute('data-n') !== t) b.setAttribute('data-n', t); } else b.removeAttribute('data-n'); }
    }
    function sync(now) {
      raf = 0;
      if (!on()) { if (room || R.hasAttribute('data-lg')) clear(); return; }
      var r = document.querySelector('.cr-room'), l = document.getElementById('msglist');
      if (!r || !l) return;
      if (r !== room || l !== list) {
        if (room) clear(); room = r; list = l; list.addEventListener('scroll', scrolled, { passive: true });
        mo = new MutationObserver(function () { stale = true; later(); setTimeout(function () { stale = true; later(); }, 460); }); mo.observe(list, { childList: true, subtree: true, characterData: true });
        if (window.ResizeObserver) { ro = new ResizeObserver(function () { stale = true; later(); }); ro.observe(room); ro.observe(list); }
      }
      people();
      if (lite() || room.matches('.cs-dark, .ts-on, .ct-active') || !place()) { if (R.getAttribute('data-lg') !== 'film') R.setAttribute('data-lg', 'film'); return; }
      if (stale || height !== list.scrollHeight) measure();
      paint();
      var st = wall.grad ? 'on grad' : 'on'; if (R.getAttribute('data-lg') !== st) R.setAttribute('data-lg', st);
      if (busy && !slow) { if (prev && now - prev < 200) { spent += now - prev; if (++frames >= 24) { if (spent / frames > 30) slow = true; frames = spent = 0; } } prev = now; }
    }
    function later() { if (!raf) raf = requestAnimationFrame(sync); }
    function scrolled() { busy = true; clearTimeout(rest); rest = setTimeout(function () { busy = false; prev = 0; later(); }, 90); if (!slow) later(); }

    var old = inst.renderVals;
    inst.renderVals = function () {
      var v = old.apply(this, arguments);
      try { if (v && v.dz) me = { bg: String(v.dz.meBg || 'var(--c-fill-3)'), ink: String(v.dz.meInk || 'inherit'), mark: String(v.dz.meMark || '') || ' ' }; if (room || on()) later(); } catch (e) { /* 略過 */ }
      return v;
    };
    addEventListener('wcs:change', function () { if (on()) { try { inst.setState({}); } catch (e) { /* 還沒掛上 */ } } later(); });
    addEventListener('resize', function () { if (room) { stale = true; later(); } });
    new MutationObserver(function () { if (room || on()) later(); }).observe(R, { attributes: true, attributeFilter: ['class', 'data-chat-style'] });
    if (on()) { try { inst.setState({}); } catch (e) { /* 還沒掛上，下一次畫的時候會補 */ } }
  });
})();
