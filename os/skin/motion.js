/* WARMTH OS · 流體膠囊（os/skin/motion.js；bridge.js 在每個畫面載入。按壓的彈縮在 bridge.js）
   用法：分頁列、分段控制、篩選膠囊這類「一排裡選一個」的容器，加上 data-wk-capsule。
     <div class="wk-seg" data-wk-capsule="tabs">  <button class="on">…</button> <button>…</button>  </div>
   - 選中的那一個照平常標記就好：.on／.active／.sel／aria-selected="true"／aria-checked="true"／aria-current。
     要用別的選擇器：data-wk-capsule-on=".picked"。
   - data-wk-capsule 的值是名字（同一頁不要重複）：容器被整個重畫時，新的膠囊會從舊位置流過來。
   - 選中項自己的底色、陰影會被拿掉（.wk-cap-cur），由後面那顆 .wk-cap 代替；樣式在 os/skin/kit.css。
   動的方式：膠囊的四個邊各是一條阻尼彈簧。往哪邊走，那一邊的邊（前緣）彈簧比較硬、先到；另一邊（後緣）比較軟、慢一點跟上，
   所以途中會被拉長；拉長時變扁、到位時稍微鼓一下再停（體積不變的感覺）。按住還沒選中的那一項時，膠囊會先朝它伸過去一點。
   只改這一顆絕對定位元素的 left／top／width／height，不碰別的排版。簡化特效（wk-lite）或系統要求減少動態：直接到位。 */
(function () {
  'use strict';
  var W = window, D = document, DE = D.documentElement;
  if (W.WKMotion) return;
  var ON = '.on,.active,.sel,.cur,.is-on,.is-active,[aria-selected="true"],[aria-checked="true"],[aria-pressed="true"],[aria-current]:not([aria-current="false"])';
  var boxes = [], memo = new Map(), scanT = 0, mq = null, reduce = false;
  try { mq = W.matchMedia('(prefers-reduced-motion: reduce)'); reduce = mq.matches; if (mq.addEventListener) mq.addEventListener('change', function () { reduce = mq.matches; }); } catch (e) { /* 舊瀏覽器 */ }
  function calm() { return W.WarmthMotion?.still() || reduce || DE.classList.contains('wk-lite'); }
  function raf(fn) { return (W.requestAnimationFrame || function (f) { return setTimeout(function () { f(Date.now()); }, 16); })(fn); }

  function activeOf(b) {
    var list;
    try { list = b.c.querySelectorAll(b.sel); } catch (e) { return null; }
    for (var i = 0; i < list.length; i++) { var el = list[i]; if (el !== b.ind && el.offsetWidth > 0 && el.offsetHeight > 0) return el; }
    return null;
  }
  // 選中項相對於容器（padding box、含捲動）的位置；容器被外層縮放時換算回沒縮放的尺寸
  function rel(c, el) {
    var a = c.getBoundingClientRect(), r = el.getBoundingClientRect();
    var kx = c.offsetWidth ? a.width / c.offsetWidth : 1, ky = c.offsetHeight ? a.height / c.offsetHeight : 1;
    if (!(kx > 0)) kx = 1; if (!(ky > 0)) ky = 1;
    var x = (r.left - a.left) / kx - c.clientLeft + c.scrollLeft, y = (r.top - a.top) / ky - c.clientTop + c.scrollTop;
    return [x, x + r.width / kx, y, y + r.height / ky];
  }
  function clamp(v, a, z) { return v < a ? a : v > z ? z : v; }
  function prog(b, i) { var d = b.tg[i] - b.st[i]; return Math.abs(d) < 0.5 ? null : (b.p[i] - b.st[i]) / d; }
  function paint(b) {
    var x0 = b.p[0], x1 = b.p[1], y0 = b.p[2], y1 = b.p[3], w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), fx = 1, fy = 1;
    if (b.moving) {
      // 「沒被拉扯時應該多寬」：起點寬與終點寬之間，照兩個邊走到哪裡內插；現在比它寬＝被拉長 → 變扁
      var pa = prog(b, 0), pb = prog(b, 1), pm = pa == null ? pb : pb == null ? pa : (pa + pb) / 2;
      if (pm != null) { var rw = (b.st[1] - b.st[0]) + ((b.tg[1] - b.tg[0]) - (b.st[1] - b.st[0])) * clamp(pm, 0, 1); fx = clamp(Math.sqrt(Math.max(1, rw) / w), 0.76, 1.09); }
      var pc = prog(b, 2), pd = prog(b, 3), pn = pc == null ? pd : pd == null ? pc : (pc + pd) / 2;
      if (pn != null) { var rh = (b.st[3] - b.st[2]) + ((b.tg[3] - b.tg[2]) - (b.st[3] - b.st[2])) * clamp(pn, 0, 1); fy = clamp(Math.sqrt(Math.max(1, rh) / h), 0.76, 1.09); }
    }
    var hh = h * fx, ww = w * fy, s = b.ind.style;
    s.left = (x0 + (w - ww) / 2).toFixed(2) + 'px'; s.top = (y0 + (h - hh) / 2).toFixed(2) + 'px';
    s.width = ww.toFixed(2) + 'px'; s.height = hh.toFixed(2) + 'px';
  }
  function tick(b, now) {
    b.raf = 0;
    if (!b.c.isConnected || b.c.__wkcap!==b) return;
    var dt = clamp((now - b.t) / 1000, 0.001, 0.034); b.t = now;
    var motion=W.WarmthMotion, n = dt > 0.018 ? 2 : 1, h = dt / n, i, j, go = false;
    if (motion) {
      var cfg=motion.config;
      for (i=0;i<4;i++) {
        var params=motion.spring() ? {stiffness:b.k[i]*cfg.stiffness/340,damping:b.d[i]*cfg.damping/26,mass:cfg.mass} :
          {stiffness:484,damping:44,mass:1};
        var state=motion.solve(dt*cfg.speed,b.p[i],b.v[i],b.tg[i],params);
        b.p[i]=calm()?b.tg[i]:state.x; b.v[i]=calm()?0:state.v;
      }
    } else {
      for (j = 0; j < n; j++) for (i = 0; i < 4; i++) {
        var a = -b.k[i] * (b.p[i] - b.tg[i]) - b.d[i] * b.v[i];
        b.v[i] += a * h; b.p[i] += b.v[i] * h;
      }
    }
    for (i = 0; i < 4; i++) if (Math.abs(b.p[i] - b.tg[i]) > 0.3 || Math.abs(b.v[i]) > 8) go = true;
    if (!go) { b.p = b.tg.slice(); b.v = [0, 0, 0, 0]; b.moving = false; }
    paint(b);
    if (go) b.raf = raf(function (t) { tick(b, t); });
  }
  // 往哪邊走，那一邊的邊比較硬（先到）；另一邊比較軟（跟上）
  var HARD = 430, HARD_D = 2 * 0.74 * Math.sqrt(430), SOFT = 165, SOFT_D = 2 * 0.8 * Math.sqrt(165);
  function aim(b, tg) {
    var cx0 = (b.p[0] + b.p[1]) / 2, cx1 = (tg[0] + tg[1]) / 2, cy0 = (b.p[2] + b.p[3]) / 2, cy1 = (tg[2] + tg[3]) / 2;
    var right = cx1 - cx0, down = cy1 - cy0;
    b.k = [HARD, HARD, HARD, HARD]; b.d = [HARD_D, HARD_D, HARD_D, HARD_D];
    if (right > 1) { b.k[0] = SOFT; b.d[0] = SOFT_D; } else if (right < -1) { b.k[1] = SOFT; b.d[1] = SOFT_D; }
    if (down > 1) { b.k[2] = SOFT; b.d[2] = SOFT_D; } else if (down < -1) { b.k[3] = SOFT; b.d[3] = SOFT_D; }
    b.st = b.p.slice(); b.tg = tg; b.moving = true;
    if (!b.raf) { b.t = (W.performance && performance.now ? performance.now() : Date.now()); b.raf = raf(function (t) { tick(b, t); }); }
  }
  function sync(b, instant) {
    if (!b.c.isConnected || b.c.__wkcap!==b) return;
    if (b.ind.parentNode !== b.c) { try { b.c.appendChild(b.ind); } catch (e) { return; } }   // 容器裡面被重畫了：膠囊放回去
    var act = activeOf(b);
    if (b.cur && b.cur !== act) b.cur.classList.remove('wk-cap-cur');
    b.cur = act;
    if (!act) { b.ind.style.opacity = '0'; b.has = false; return; }
    if (!act.classList.contains('wk-cap-cur')) act.classList.add('wk-cap-cur');
    var cs = null, tg = rel(b.c, act);
    try { cs = getComputedStyle(act); } catch (e) { cs = null; }
    if (cs && cs.borderTopLeftRadius && cs.borderTopLeftRadius !== '0px') b.ind.style.borderRadius = cs.borderTopLeftRadius;
    b.ind.style.opacity = '1';
    if (!b.has || instant || calm()) {
      b.has = true; b.p = tg.slice(); b.tg = tg; b.st = tg.slice(); b.v = [0, 0, 0, 0]; b.moving = false;
      paint(b);
    } else {
      var same = true; for (var i = 0; i < 4; i++) if (Math.abs(tg[i] - b.tg[i]) > 0.5) same = false;
      if (!same || b.nudged) aim(b, tg);
    }
    b.nudged = false;
    if (b.key) {
      memo.delete(b.key);
      memo.set(b.key,tg.slice());
      if (memo.size>96) memo.delete(memo.keys().next().value);
    }
  }
  // Hidden dialogs and off-screen widget editors often contain several
  // switch groups. Wait for first visibility before measuring their boxes.
  var pending = new Set();
  var firstView = W.IntersectionObserver && new W.IntersectionObserver(function (items) {
    items.forEach(function (entry) {
      var c=entry.target;
      if (!entry.isIntersecting || !pending.has(c)) return;
      firstView.unobserve(c);
      pending.delete(c);
      if (c.isConnected && !c.closest('x-dc')) make(c);
    });
  });
  function make(c) {
    if (!c || c.closest('x-dc')) return;
    if (firstView && pending.delete(c)) firstView.unobserve(c);
    if (c.__wkcap) return c.__wkcap;
    var ind = D.createElement('i'); ind.className = 'wk-cap'; ind.setAttribute('aria-hidden', 'true');
    var b = { c: c, ind: ind, key: c.getAttribute('data-wk-capsule') || '', sel: c.getAttribute('data-wk-capsule-on') || ON,
      p: [0, 0, 0, 0], v: [0, 0, 0, 0], tg: [0, 0, 0, 0], st: [0, 0, 0, 0], k: [HARD, HARD, HARD, HARD], d: [HARD_D, HARD_D, HARD_D, HARD_D], has: false, moving: false, raf: 0, t: 0, cur: null, nudged: false };
    c.__wkcap = b;
    try { if (getComputedStyle(c).position === 'static') c.style.position = 'relative'; } catch (e) { /* 略過 */ }
    c.style.isolation = 'isolate';
    c.classList.add('wk-capbox');
    c.appendChild(ind);
    // 容器之前被整個重畫過：先放在舊位置，再流到新的
    var old = b.key && memo.get(b.key);
    if (old && !calm()) { b.has = true; b.p = old.slice(); b.tg = old.slice(); b.st = old.slice(); paint(b); }
    try {
      b.mo = new MutationObserver(function () {
        if (!b.syncQ) b.syncQ=raf(function () { b.syncQ=0; sync(b); });
      });
      b.mo.observe(c, { attributes: true, attributeFilter: ['class', 'aria-selected', 'aria-checked', 'aria-current', 'aria-pressed', 'hidden'], childList: true, subtree: true });
    } catch (e) { /* 略過 */ }
    try { if (W.ResizeObserver) { b.ro = new ResizeObserver(function () { sync(b, !b.moving); }); b.ro.observe(c); } } catch (e) { /* 略過 */ }
    boxes.push(b);
    sync(b);
    return b;
  }
  function scan() {
    clearTimeout(scanT);
    scanT = 0;
    for (var i = boxes.length - 1; i >= 0; i--) if (!boxes[i].c.isConnected) {
      var x = boxes[i]; try { x.mo && x.mo.disconnect(); x.ro && x.ro.disconnect(); } catch (e) { /* 略過 */ }
      if (x.raf) (W.cancelAnimationFrame || W.clearTimeout).call(W,x.raf);
      if (x.syncQ) (W.cancelAnimationFrame || W.clearTimeout).call(W,x.syncQ);
      if (x.cur) x.cur.classList.remove('wk-cap-cur');
      x.c.classList.remove('wk-capbox');
      x.ind.remove();
      delete x.c.__wkcap;
      boxes.splice(i, 1);
    }
    pending.forEach(function (c) {
      if (!c.isConnected || !c.hasAttribute('data-wk-capsule')) { firstView.unobserve(c); pending.delete(c); }
    });
    var list = D.querySelectorAll('[data-wk-capsule]');
    // <x-dc> 裡的是頁面樣板的原稿、還沒畫出來：不能動（慢的裝置上會搶在樣板被讀走之前改到它，之後整頁要重新編譯、重畫一次）
    for (var j=0;j<list.length;j++) {
      var c=list[j];
      if (c.__wkcap || pending.has(c) || c.closest('x-dc')) continue;
      if (!firstView) make(c);
      else { pending.add(c); firstView.observe(c); }
    }
  }
  function later() { if (!scanT) scanT = setTimeout(scan, 90); }

  // 按住還沒選中的那一項：膠囊先朝它伸過去一點（放開後不管有沒有換，都會回到該在的位置）
  function boxOf(t) { var c = t && t.closest ? t.closest('[data-wk-capsule]') : null; return c && c.__wkcap ? c.__wkcap : null; }
  D.addEventListener('pointerdown', function (e) {
    var b = boxOf(e.target); if (!b || !b.has || calm() || !b.cur) return;
    var it = e.target; while (it && it.parentNode !== b.c) it = it.parentNode;
    if (!it || it === b.ind || it === b.cur || b.cur.contains(e.target)) return;
    var r = rel(b.c, it), tg = b.tg.slice(), reach = 9;
    if ((r[0] + r[1]) / 2 > (tg[0] + tg[1]) / 2 + 1) tg[1] += reach; else if ((r[0] + r[1]) / 2 < (tg[0] + tg[1]) / 2 - 1) tg[0] -= reach;
    if ((r[2] + r[3]) / 2 > (tg[2] + tg[3]) / 2 + 4) tg[3] += reach; else if ((r[2] + r[3]) / 2 < (tg[2] + tg[3]) / 2 - 4) tg[2] -= reach;
    aim(b, tg); b.nudged = true;
  }, { passive: true, capture: true });
  function settle(e) { var b = boxOf(e.target) || null; for (var i = 0; i < boxes.length; i++) if (boxes[i].nudged && boxes[i] !== b) b = boxes[i]; if (b && b.nudged) setTimeout(function () { sync(b); }, 70); }
  D.addEventListener('pointerup', settle, { passive: true, capture: true });
  D.addEventListener('pointercancel', settle, { passive: true, capture: true });

  try { new MutationObserver(later).observe(DE, { childList: true, subtree: true }); } catch (e) { /* 略過 */ }
  W.addEventListener('resize', function () { for (var i = 0; i < boxes.length; i++) sync(boxes[i], true); });
  W.addEventListener('load', scan);
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', scan); else scan();

  W.WKMotion = {
    scan: scan,
    capsule: function (el) { return el ? !!make(el) : false; },                                   // 手動啟用某個容器
    sync: function (el) { if (el && el.__wkcap) sync(el.__wkcap); else for (var i = 0; i < boxes.length; i++) sync(boxes[i]); }   // 位置變了（例如字數變了）叫它重算
  };
})();
