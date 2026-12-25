/* WARMTH OS 動效庫（每個畫面都會載入）
   漸進模糊景深、邊緣漸進模糊、卡片立體透視、點擊光效、液態玻璃底欄、Cover Flow、專輯取色、共享元素飛行。
   開關存在 localStorage 的 warmth.fx：朋友圈（moments）、音樂（musicfx）兩個總開關在「我的 → 外觀與主題 → 動效與靈動島」，
   個別效果（depth、edge、tilt、light、liquid、coverflow、tint、lyric）預設都開；
   系統「減少動態」或 WARMTH 的省電模式開著時，會動的效果一律不跑，只留靜態的樣子。
   效果只改 translate／scale／filter 這些設計稿沒用到的屬性，或畫在自己的覆蓋層上，不會蓋掉畫面原本的樣式。 */
(function () {
  'use strict';
  if (window.FX) return;

  // ---------- 開關 ----------
  var KEY = 'warmth.fx';
  var DEF = { island: true, wxui: true, depth: true, edge: true, tilt: true, light: true, moments: true, musicfx: true, coverflow: true, liquid: true, tint: true, lyric: true };
  var MOVING = { depth: 1, tilt: 1, light: 1, moments: 1, musicfx: 0, coverflow: 0, liquid: 0, edge: 0, tint: 0, lyric: 0, island: 0, wxui: 0 };
  function read() {
    var o = null;
    try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; }
    var out = {};
    Object.keys(DEF).forEach(function (k) { out[k] = o && typeof o[k] === 'boolean' ? o[k] : DEF[k]; });
    return out;
  }
  var flags = read(), subs = [];
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  function lowPower() { try { return localStorage.getItem('warmth.lowpower') === '1'; } catch (e) { return false; } }
  function reduced() { return window.WarmthFluid?.policy.motion === false || !!(mq && mq.matches) || lowPower(); }
  function on(k) { return !!flags[k] && !(MOVING[k] && reduced()); }
  function notify() { subs.slice().forEach(function (fn) { try { fn(flags); } catch (e) { console.warn('[FX]', e); } }); }
  function set(k, v) {
    if (!(k in DEF)) return;
    flags[k] = !!v;
    try { localStorage.setItem(KEY, JSON.stringify(flags)); } catch (e) {}
    notify();
    try { window.dispatchEvent(new CustomEvent('wos:fx', { detail: flags })); } catch (e) {}
  }
  function watch(fn) { subs.push(fn); return function () { subs = subs.filter(function (f) { return f !== fn; }); }; }
  window.addEventListener('storage', function (e) { if (e.key === KEY || e.key === 'warmth.lowpower') { flags = read(); notify(); } });
  window.addEventListener('wos:fluid', notify);
  if (mq && mq.addEventListener) mq.addEventListener('change', notify);

  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- 漸進模糊景深：滑動時離焦點越遠的卡片越模糊、越往後退，停下來就回到清楚 ----------
  function depth(scroller, sel, opt) {
    opt = opt || {};
    var focus = opt.focus == null ? 0.42 : opt.focus, maxBlur = opt.blur || 6, raf = 0, last = scroller.scrollTop, v = 0, I = 0, items = [], dirty = true;
    function collect() { items = Array.prototype.slice.call(scroller.querySelectorAll(sel)); dirty = false; }
    function clear(it) { it.style.translate = ''; it.style.scale = ''; it.style.filter = ''; it.__fxd = 0; }
    function reset() { items.forEach(function (it) { if (it.__fxd) clear(it); }); I = 0; v = 0; }
    function frame() {
      raf = 0;
      if (!on('depth')) { reset(); return; }
      if (dirty) collect();
      var st = scroller.scrollTop, d = st - last; last = st;
      v = v * 0.55 + d * 0.45;
      I = Math.max(I * 0.84, Math.min(1, Math.abs(v) / 24));
      var r = scroller.getBoundingClientRect(), fy = r.top + r.height * focus, half = Math.max(1, r.height * 0.6);
      var lowQ = opt.low && opt.low();
      for (var i = 0; i < items.length; i++) {
        var it = items[i], b = it.getBoundingClientRect();
        if (b.bottom < r.top - 80 || b.top > r.bottom + 80) { if (it.__fxd) clear(it); continue; }
        var c = (b.top + b.height / 2 - fy) / half, a = Math.min(1, Math.abs(c));
        var blur = lowQ ? 0 : I * Math.max(0, a - 0.18) * maxBlur;
        it.style.translate = '0 ' + clamp(v * a * 0.32, -22, 22).toFixed(1) + 'px';
        it.style.scale = (1 - I * a * 0.04).toFixed(4);
        it.style.filter = blur > 0.25 ? 'blur(' + blur.toFixed(2) + 'px)' : '';
        it.__fxd = 1;
      }
      if (I > 0.012) raf = requestAnimationFrame(frame); else reset();
    }
    function onScroll() { if (!raf) raf = requestAnimationFrame(frame); }
    scroller.addEventListener('scroll', onScroll, { passive: true });
    var mo = new MutationObserver(function () { dirty = true; });
    mo.observe(scroller, { childList: true, subtree: true });
    return { destroy: function () { scroller.removeEventListener('scroll', onScroll); mo.disconnect(); reset(); }, refresh: function () { dirty = true; } };
  }

  // ---------- 邊緣漸進模糊：內容捲到上下緣時，一層一層慢慢糊掉（不是一條硬邊） ----------
  function edge(scroller, opt) {
    opt = opt || {};
    var host = opt.host || scroller.parentElement, bands = {};
    if (!host) return { destroy: function () {} };
    function band(where) {
      var el = document.createElement('div');
      el.className = 'fx-edge ' + where;
      el.setAttribute('aria-hidden', 'true');
      var steps = [1, 2, 4, 8, 14];
      el.innerHTML = steps.map(function (b, i) { return '<i style="--b:' + b + 'px;--s:' + (i * 16) + '%;--e:' + (i * 16 + 34) + '%"></i>'; }).join('') + '<b></b>';
      host.appendChild(el);
      return el;
    }
    var hs = getComputedStyle(host).position;
    if (hs === 'static') host.style.position = 'relative';
    if (opt.top !== false) bands.top = band('top');
    if (opt.bottom !== false) bands.bottom = band('bottom');
    function place() {
      var hr = host.getBoundingClientRect(), sr = scroller.getBoundingClientRect(), k = hr.width / (host.offsetWidth || hr.width || 1) || 1;
      var left = (sr.left - hr.left) / k, top = (sr.top - hr.top) / k, w = sr.width / k, h = sr.height / k, bh = opt.size || 70;
      if (bands.top) { var t = bands.top.style; t.left = left + 'px'; t.width = w + 'px'; t.top = (top + (opt.topInset || 0)) + 'px'; t.height = bh + 'px'; }
      if (bands.bottom) { var u = bands.bottom.style; u.left = left + 'px'; u.width = w + 'px'; u.top = (top + h - bh - (opt.bottomInset || 0)) + 'px'; u.height = bh + 'px'; }
      vis();
    }
    function vis() {
      var ok = on('edge'), st = scroller.scrollTop, max = scroller.scrollHeight - scroller.clientHeight;
      if (bands.top) bands.top.classList.toggle('on', ok && st > 4);
      if (bands.bottom) bands.bottom.classList.toggle('on', ok && max - st > 4);
    }
    scroller.addEventListener('scroll', vis, { passive: true });
    var ro = window.ResizeObserver ? new ResizeObserver(place) : null;
    if (ro) { ro.observe(scroller); ro.observe(host); }
    var off = watch(vis);
    place();
    setTimeout(place, 400);
    return { destroy: function () { off(); if (ro) ro.disconnect(); Object.keys(bands).forEach(function (k) { bands[k].remove(); }); }, place: place };
  }

  // ---------- 卡片立體透視：按住卡片會朝手指那邊微微傾斜，放開彈回 ----------
  function tilt(root, sel, opt) {
    opt = opt || {};
    var max = opt.max || 7, cur = null;
    function down(e) {
      if (!on('tilt') || e.button > 0) return;
      var el = e.target.closest && e.target.closest(sel);
      if (!el || !root.contains(el) || !el.animate) return;
      var r = el.getBoundingClientRect();
      cur = { el: el, r: r, id: e.pointerId, an: null };
      move(e);
    }
    function frameFor(e) {
      var r = cur.r, dx = clamp((e.clientX - r.left) / r.width - 0.5, -0.5, 0.5), dy = clamp((e.clientY - r.top) / r.height - 0.5, -0.5, 0.5);
      return 'perspective(900px) rotateX(' + (-dy * max * 2).toFixed(2) + 'deg) rotateY(' + (dx * max * 2).toFixed(2) + 'deg)';
    }
    function move(e) {
      if (!cur || e.pointerId !== cur.id) return;
      var tf = frameFor(e);
      if (!cur.an) { try { cur.an = cur.el.animate([{ transform: 'perspective(900px)' }, { transform: tf }], { duration: 160, easing: 'ease-out', fill: 'forwards', composite: 'add' }); } catch (x) { cur.an = cur.el.animate([{ transform: tf }], { duration: 160, fill: 'forwards' }); } }
      else { try { cur.an.effect.setKeyframes([{ transform: tf }, { transform: tf }]); } catch (x) {} }
    }
    function up(e) {
      if (!cur || (e && e.pointerId !== cur.id)) return;
      var c = cur; cur = null;
      if (!c.an) return;
      var from;
      try { from = c.an.effect.getKeyframes().slice(-1)[0].transform; } catch (x) { from = 'none'; }
      c.an.cancel();
      try { c.el.animate([{ transform: from }, { transform: 'perspective(900px)' }], { duration: 520, easing: 'cubic-bezier(.3,1.6,.5,1)', composite: 'add' }); } catch (x) {}
    }
    root.addEventListener('pointerdown', down, { passive: true });
    root.addEventListener('pointermove', move, { passive: true });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (t) { root.addEventListener(t, up, { passive: true }); });
  }

  // ---------- 點擊光效：按下去的位置亮起一圈柔光（畫在自己的覆蓋層，不碰畫面元素） ----------
  var lightLayer = null;
  function light(root, sel, opt) {
    opt = opt || {};
    sel = sel || 'button,a,[role="button"],.tap,label';
    root.addEventListener('pointerdown', function (e) {
      if (!on('light') || e.button > 0) return;
      var el = e.target.closest && e.target.closest(sel);
      if (!el || !root.contains(el) || el.disabled) return;
      var r = el.getBoundingClientRect();
      if (r.width < 18 || r.height < 18 || r.width * r.height > 360000) return;
      if (!lightLayer) { lightLayer = document.createElement('div'); lightLayer.className = 'fx-lights'; lightLayer.setAttribute('aria-hidden', 'true'); document.body.appendChild(lightLayer); }
      var cs = getComputedStyle(el), box = document.createElement('div'), dot = document.createElement('i');
      box.className = 'fx-light';
      box.style.left = r.left + 'px'; box.style.top = r.top + 'px'; box.style.width = r.width + 'px'; box.style.height = r.height + 'px';
      box.style.borderRadius = cs.borderRadius;
      var x = e.clientX - r.left, y = e.clientY - r.top, R = Math.hypot(Math.max(x, r.width - x), Math.max(y, r.height - y));
      dot.style.left = x + 'px'; dot.style.top = y + 'px'; dot.style.width = dot.style.height = (R * 2) + 'px';
      if (opt.color) dot.style.setProperty('--c', opt.color);
      box.appendChild(dot); lightLayer.appendChild(box);
      var an = dot.animate([{ transform: 'translate(-50%,-50%) scale(.08)', opacity: 0.9 }, { transform: 'translate(-50%,-50%) scale(1)', opacity: 0 }], { duration: 640, easing: 'cubic-bezier(.2,.8,.2,1)' });
      an.onfinish = function () { box.remove(); };
    }, { passive: true });
  }

  // ---------- 液態玻璃底欄：選中的玻璃泡可以拖著跑，會拉長、會回彈，放開吸到最近的一格 ----------
  function liquid(bar, opt) {
    opt = opt || {};
    var tabs = function () { return Array.prototype.slice.call(bar.querySelectorAll(opt.tabs || '[data-tab]')); };
    var drop = document.createElement('i');
    drop.className = 'fx-drop'; drop.setAttribute('aria-hidden', 'true');
    bar.insertBefore(drop, bar.firstChild);
    bar.classList.add('fx-liquid');
    var x = 0, w = 0, vx = 0, tx = 0, tw = 0, raf = 0, drag = null, idx = -1;
    function rectOf(i) {
      var t = tabs()[i]; if (!t) return null;
      var br = bar.getBoundingClientRect(), r = t.getBoundingClientRect(), k = br.width / (bar.offsetWidth || br.width) || 1;
      return { x: (r.left - br.left) / k, w: r.width / k, y: (r.top - br.top) / k, h: r.height / k };
    }
    function paint() {
      var stretch = clamp(Math.abs(vx) / 26, 0, 0.45);
      drop.style.transform = 'translateX(' + x.toFixed(2) + 'px) scale(' + (1 + stretch).toFixed(3) + ',' + (1 - stretch * 0.45).toFixed(3) + ')';
      drop.style.width = w.toFixed(1) + 'px';
      drop.style.setProperty('--hx', (drag ? drag.hx : 50) + '%');
    }
    function step() {
      raf = 0;
      var k = drag ? 0.32 : 0.16, d = drag ? 0.62 : 0.72;
      var ax = (tx - x) * k; vx = (vx + ax) * d; x += vx;
      w += (tw - w) * 0.25;
      paint();
      if (drag || Math.abs(tx - x) > 0.3 || Math.abs(vx) > 0.3 || Math.abs(tw - w) > 0.3) raf = requestAnimationFrame(step);
      else { x = tx; w = tw; vx = 0; paint(); }
    }
    function go() { if (!raf) raf = requestAnimationFrame(step); }
    function snap(i, instant) {
      var r = rectOf(i); if (!r) return;
      idx = i;
      var pad = opt.pad == null ? 4 : opt.pad;
      tx = r.x + pad; tw = r.w - pad * 2;
      drop.style.top = (r.y + (opt.inset || 0)) + 'px'; drop.style.height = (r.h - (opt.inset || 0) * 2) + 'px';
      if (instant || !on('liquid')) { x = tx; w = tw; vx = 0; paint(); return; }
      go();
    }
    function nearest(px) {
      var ts = tabs(), best = 0, bd = 1e9;
      ts.forEach(function (t, i) { var r = rectOf(i); var c = r.x + r.w / 2, dd = Math.abs(c - px); if (dd < bd) { bd = dd; best = i; } });
      return best;
    }
    bar.addEventListener('pointerdown', function (e) {
      if (!on('liquid') || e.button > 0) return;
      var t = e.target.closest && e.target.closest(opt.tabs || '[data-tab]');
      if (!t || !bar.contains(t)) return;
      var br = bar.getBoundingClientRect(), k = br.width / (bar.offsetWidth || br.width) || 1;
      drag = { id: e.pointerId, sx: e.clientX, k: k, br: br, moved: false, hx: 50 };
      drop.classList.add('hold');
    }, { passive: true });
    bar.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var px = (e.clientX - drag.br.left) / drag.k;
      if (!drag.moved && Math.abs(e.clientX - drag.sx) < 6) return;
      if (!drag.moved) { drag.moved = true; try { bar.setPointerCapture(e.pointerId); } catch (x2) {} }
      tx = px - tw / 2;
      drag.hx = clamp(((px - x) / Math.max(1, w)) * 100, 0, 100);
      go();
    }, { passive: true });
    function end(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var moved = drag.moved, px = (e.clientX - drag.br.left) / drag.k;
      drag = null; drop.classList.remove('hold');
      if (!moved) return; // 一般點擊交給按鈕自己處理（會呼叫 setActive）
      var i = nearest(px);
      snap(i);
      if (opt.onPick) opt.onPick(i); else { var t = tabs()[i]; if (t) t.click(); }
      if (e.cancelable) e.preventDefault();
    }
    bar.addEventListener('pointerup', end);
    bar.addEventListener('pointercancel', function (e) { if (drag && e.pointerId === drag.id) { drag = null; drop.classList.remove('hold'); snap(idx); } });
    // 拖過去之後瀏覽器還會補一個 click：吃掉，避免點到放開位置以外的那格
    var swallow = false;
    bar.addEventListener('pointerup', function (e) { swallow = !!(e.defaultPrevented); }, true);
    bar.addEventListener('click', function (e) { if (swallow) { swallow = false; e.stopPropagation(); e.preventDefault(); } }, true);
    var ro = window.ResizeObserver ? new ResizeObserver(function () { snap(idx < 0 ? 0 : idx, true); }) : null;
    if (ro) ro.observe(bar);
    return { set: function (i, instant) { snap(i, instant); }, el: drop };
  }

  // ---------- Cover Flow：3D 封面牆，左右滑、會慣性、會吸附，點中間那張打開 ----------
  function coverflow(host, items, opt) {
    opt = opt || {};
    var pos = clamp(opt.index || 0, 0, Math.max(0, items.length - 1)), vel = 0, target = pos, raf = 0, drag = null, size = opt.size || 168, gap = opt.gap || 0.62;
    host.classList.add('fx-cf');
    host.innerHTML = '<div class="fx-cf-stage" role="listbox" aria-label="' + esc(opt.label || '專輯') + '" tabindex="0"></div><div class="fx-cf-cap" aria-live="polite"><b></b><small></small></div>';
    var stage = host.querySelector('.fx-cf-stage'), cap = host.querySelector('.fx-cf-cap');
    stage.style.height = (size + 34) + 'px';
    var els = items.map(function (it, i) {
      var el = document.createElement('div');
      el.className = 'fx-cf-item'; el.setAttribute('role', 'option'); el.setAttribute('aria-label', it.title + (it.sub ? '，' + it.sub : ''));
      el.style.width = el.style.height = size + 'px';
      el.style.marginLeft = (-size / 2) + 'px';
      el.innerHTML = '<div class="fx-cf-art" style="' + esc(it.style || '') + '">' + (it.html || '') + '</div>';
      el.addEventListener('click', function (e) {
        if (drag && drag.moved) return;
        if (Math.round(pos) === i && Math.abs(pos - i) < 0.08) { if (opt.onOpen) opt.onOpen(i, el.querySelector('.fx-cf-art').getBoundingClientRect(), e); }
        else { target = i; vel = 0; run(); }
      });
      stage.appendChild(el);
      return el;
    });
    var lastIdx = -1;
    function paint() {
      var W = host.clientWidth || 360;
      for (var i = 0; i < els.length; i++) {
        var p = i - pos, ap = Math.abs(p), sp = clamp(p, -1, 1), el = els[i];
        if (ap > 6) { el.style.visibility = 'hidden'; continue; }
        el.style.visibility = '';
        var x = ap < 1 ? p * size * 0.78 : Math.sign(p) * (size * 0.78 + (ap - 1) * size * gap * 0.42);
        var rot = -sp * 62, z = -Math.min(1, ap) * 150 - Math.max(0, ap - 1) * 26;
        el.style.transform = 'translateX(' + x.toFixed(1) + 'px) translateZ(' + z.toFixed(1) + 'px) rotateY(' + rot.toFixed(2) + 'deg)';
        el.style.zIndex = String(1000 - Math.round(ap * 10));
        el.style.filter = ap > 0.5 ? 'brightness(' + (1 - Math.min(0.45, (ap - 0.5) * 0.18)).toFixed(3) + ')' : '';
        el.setAttribute('aria-selected', String(Math.round(pos) === i));
      }
      var ci = clamp(Math.round(pos), 0, els.length - 1);
      if (ci !== lastIdx) {
        lastIdx = ci;
        cap.querySelector('b').textContent = items[ci] ? items[ci].title : '';
        cap.querySelector('small').textContent = items[ci] ? items[ci].sub || '' : '';
        if (opt.onChange) opt.onChange(ci);
      }
    }
    function run() { if (!raf) raf = requestAnimationFrame(tick); }
    function tick() {
      raf = 0;
      if (drag) return;
      var k = 0.12, d = 0.7;
      vel = (vel + (target - pos) * k) * d;
      pos += vel;
      if (Math.abs(target - pos) < 0.001 && Math.abs(vel) < 0.001) { pos = target; paint(); return; }
      paint();
      raf = requestAnimationFrame(tick);
    }
    stage.addEventListener('pointerdown', function (e) {
      if (e.button > 0) return;
      drag = { id: e.pointerId, x: e.clientX, p0: pos, t: performance.now(), v: 0, lx: e.clientX, lt: performance.now(), moved: false, k: (host.getBoundingClientRect().width / (host.clientWidth || 1)) || 1 };
    });
    stage.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = (e.clientX - drag.x) / drag.k;
      if (!drag.moved && Math.abs(dx) < 6) return;
      if (!drag.moved) { drag.moved = true; try { stage.setPointerCapture(e.pointerId); } catch (x2) {} }
      var now = performance.now(), dt = Math.max(1, now - drag.lt);
      drag.v = drag.v * 0.6 + ((e.clientX - drag.lx) / drag.k / dt) * 0.4; drag.lx = e.clientX; drag.lt = now;
      pos = clamp(drag.p0 - dx / (size * 0.78), -0.4, els.length - 0.6);
      paint();
    });
    function up(e) {
      if (!drag || (e && e.pointerId !== drag.id)) return;
      var d = drag; drag = null;
      if (!d.moved) return;
      var fling = -d.v * 6.5;
      target = clamp(Math.round(pos + fling), 0, els.length - 1);
      vel = 0;
      run();
      // 拖完瀏覽器會補一個 click：短暫標成「剛拖過」，那個 click 就不會打開封面
      drag = { moved: true, id: -1 }; setTimeout(function () { if (drag && drag.id === -1) drag = null; run(); }, 40);
    }
    stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
    stage.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { target = clamp(Math.round(target) + 1, 0, els.length - 1); run(); e.preventDefault(); }
      else if (e.key === 'ArrowLeft') { target = clamp(Math.round(target) - 1, 0, els.length - 1); run(); e.preventDefault(); }
      else if (e.key === 'Enter' && opt.onOpen) { var i = Math.round(pos); opt.onOpen(i, els[i].querySelector('.fx-cf-art').getBoundingClientRect(), e); }
    });
    paint();
    return {
      go: function (i, instant) { target = clamp(i, 0, els.length - 1); if (instant) { pos = target; vel = 0; paint(); } else run(); },
      get index() { return Math.round(pos); },
      destroy: function () { host.innerHTML = ''; host.classList.remove('fx-cf'); }
    };
  }

  // ---------- 專輯取色：背景顏色平滑過渡（註冊成可動畫的顏色變數） ----------
  var registered = false;
  function registerTint() {
    if (registered || !window.CSS || !CSS.registerProperty) return;
    registered = true;
    ['--fx-ta', '--fx-tb', '--fx-tc'].forEach(function (n, i) {
      try { CSS.registerProperty({ name: n, syntax: '<color>', inherits: true, initialValue: ['#1B2147', '#5B4C9A', '#0B0E22'][i] }); } catch (e) { /* 已經註冊過 */ }
    });
  }
  function tint(el, a, b, c) {
    registerTint();
    el.style.setProperty('--fx-ta', a); el.style.setProperty('--fx-tb', b); if (c) el.style.setProperty('--fx-tc', c);
  }

  // ---------- 共享元素飛行：從一個框飛到另一個框（例如封面飛進播放頁） ----------
  function fly(from, to, style, opt) {
    opt = opt || {};
    if (reduced() || !document.body.animate) return Promise.resolve();
    var el = document.createElement('div');
    el.className = 'fx-fly';
    el.setAttribute('style', style || '');
    el.style.left = from.left + 'px'; el.style.top = from.top + 'px'; el.style.width = from.width + 'px'; el.style.height = from.height + 'px';
    if (opt.radius) el.style.borderRadius = opt.radius;
    document.body.appendChild(el);
    var dx = to.left - from.left, dy = to.top - from.top, sx = to.width / Math.max(1, from.width), sy = to.height / Math.max(1, from.height);
    var an = el.animate([{ transform: 'translate(0,0) scale(1,1)', opacity: 1 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + sx + ',' + sy + ')', opacity: opt.fade === false ? 1 : 0.9 }], { duration: opt.duration || 520, easing: 'cubic-bezier(.3,.9,.2,1)', fill: 'forwards' });
    return new Promise(function (res) { an.onfinish = function () { el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 180, fill: 'forwards' }).onfinish = function () { el.remove(); }; res(); }; });
  }

  window.FX = { on: on, set: set, flags: function () { return Object.assign({}, flags); }, watch: watch, reduced: reduced, DEF: DEF,
    depth: depth, edge: edge, tilt: tilt, light: light, liquid: liquid, coverflow: coverflow, tint: tint, fly: fly, esc: esc };
})();
