/* 看大圖的手勢（pinch-view.js）
 *
 *   var g = YWPinch.attach(stage, target, {
 *     zoom: true,               // 照片可以縮放；佔位卡片傳 false，只留下滑關閉
 *     backdrop: bdEl,           // 下滑時跟著變淡的黑底
 *     fade: [capEl, barEl],     // 下滑時跟著變淡的文字和按鈕
 *     onTap: fn,                // 單擊（沒有縮放、沒有拖動）：通常是關閉
 *     onClose: fn               // 下滑（或上滑）夠遠／夠快：呼叫者負責真的關掉
 *   });
 *   g.destroy();
 *
 * 手勢：兩指縮放（以兩指中點為準）、放大後單指拖動、雙擊在點的位置放大／還原、往下或往上滑關閉、
 *      滑鼠滾輪縮放、鍵盤 + − 0。
 * 只動 transform 與 opacity（不碰寬高與位置），系統開「減少動態」時回彈與飛出都直接到位。
 */
(function () {
  'use strict';
  if (window.YWPinch) return;

  var MAX = 4, DOUBLE = 2.5, TAP_MS = 260, TAP_MOVE = 10, CLOSE_DIST = 120, CLOSE_SPEED = 0.6;
  var EASE = 'cubic-bezier(.2,.9,.2,1)';
  function reduce() { try { return window.WarmthMotion?.still() || window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  // 超出範圍時越拉越緊（像橡皮筋），放手再彈回
  function soft(v, a, b) {
    if (v < a) return a - (a - v) / (1 + (a - v) / 0.6);
    if (v > b) return b + (v - b) / (1 + (v - b) / 1.5);
    return v;
  }

  function attach(stage, target, o) {
    o = o || {};
    var canZoom = o.zoom !== false;
    const motion=window.WarmthMotion;
    const time=()=>motion?.ms('refresh') ?? 240;
    function pickUp() {
      const from=motion?.takeImage(target);
      if (!from) return false;
      tx=from.x;ty=from.y;s=from.scale;
      return true;
    }
    var s = 1, tx = 0, ty = 0;              // 目前的縮放與位移（以圖片中心為原點）
    var pts = {};                           // 正在按著的指頭
    var g = null;                           // 進行中的手勢
    var lastTap = null, tapTimer = 0, closed = false;
    var fades = (o.fade || []).filter(Boolean);

    stage.style.touchAction = 'none';
    target.style.transformOrigin = '50% 50%';
    target.style.willChange = 'transform';
    target.setAttribute('draggable', 'false');

    function apply(anim,velocity=0) {
      const ease=motion?.easing(velocity) || EASE;
      var t = anim && !reduce() ? 'transform '+time()+'ms '+ease : 'none';
      target.style.transition = t;
      target.style.transform = (s === 1 && tx === 0 && ty === 0) ? '' : 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + s.toFixed(4) + ')';
    }
    function setFade(k, anim) {   // k＝1 完全不透明；只在下滑時用
      var t = anim && !reduce() ? 'opacity '+time()+'ms '+(motion?.easing(0,true)||EASE) : 'none';
      if (o.backdrop) { o.backdrop.style.transition = t; o.backdrop.style.opacity = k === 1 ? '' : String(0.94 * k); }
      fades.forEach(function (el) { el.style.transition = t; el.style.opacity = k === 1 ? '' : String(k); });
    }
    // 圖片沒有變形時的中心與大小（用 offset 算，不受目前 transform 與回彈動畫影響）
    function base() {
      var r = stage.getBoundingClientRect(), w = target.offsetWidth, h = target.offsetHeight;
      var inStage = target.offsetParent === stage;
      var ox = inStage ? target.offsetLeft : (stage.clientWidth - w) / 2;
      var oy = inStage ? target.offsetTop : (stage.clientHeight - h) / 2;
      return { cx: r.left + ox + w / 2, cy: r.top + oy + h / 2, w: w, h: h };
    }
    function view() {
      var v = (o.viewport || stage.parentNode || stage).getBoundingClientRect();
      return { l: v.left, t: v.top, r: v.right, b: v.bottom, w: v.width, h: v.height };
    }
    // 放大後可以拖到哪裡：圖比畫面大，邊緣最多拖到畫面邊；比畫面小，整張留在畫面裡（不會突然跳去置中）
    function limits(sc) {
      if (sc <= 1) return { x0: 0, x1: 0, y0: 0, y1: 0 };
      var B = base(), V = view(), w = B.w * sc, h = B.h * sc;
      var xa = V.l + w / 2, xb = V.r - w / 2, ya = V.t + h / 2, yb = V.b - h / 2;
      return { x0: Math.min(xa, xb) - B.cx, x1: Math.max(xa, xb) - B.cx, y0: Math.min(ya, yb) - B.cy, y1: Math.max(ya, yb) - B.cy };
    }
    function settle(anim) {
      s = clamp(s, 1, MAX);
      if (s < 1.02) { s = 1; tx = 0; ty = 0; }
      else { var L = limits(s); tx = clamp(tx, L.x0, L.x1); ty = clamp(ty, L.y0, L.y1); }
      apply(anim);
    }
    // 以畫面上的一點為準縮放到 s2（那一點下的圖片內容不動）
    function zoomAt(s2, px, py, anim) {
      var B = base();
      var k = s2 / s;
      tx = px - B.cx - k * (px - B.cx - tx);
      ty = py - B.cy - k * (py - B.cy - ty);
      s = s2;
      settle(anim);
    }
    function ids() { return Object.keys(pts); }
    function mid() { var k = ids(), a = pts[k[0]], b = pts[k[1]]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; }

    function startPinch() {
      pickUp();
      var m = mid(), B = base();
      g = { kind: 'pinch', s0: s, d0: m.d, qx: (m.x - B.cx - tx) / s, qy: (m.y - B.cy - ty) / s, moved: true };
      clearTimeout(tapTimer); lastTap = null;
    }

    function down(e) {
      if (closed) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      try { stage.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
      var n = ids().length;
      if (n === 2 && canZoom) { startPinch(); return; }
      if (n > 2) return;
      g = { kind: 'one', x0: e.clientX, y0: e.clientY, tx0: tx, ty0: ty, t0: e.timeStamp, moved: false, mode: '', hist: [{ y: e.clientY, x: e.clientX, t: e.timeStamp }] };
    }
    function move(e) {
      if (closed || !pts[e.pointerId]) return;
      pts[e.pointerId] = { x: e.clientX, y: e.clientY };
      if (!g) return;
      e.preventDefault();
      if (g.kind === 'pinch') {
        if (ids().length < 2) return;
        var m = mid(), B = base();
        s = soft(g.s0 * m.d / g.d0, 1, MAX);
        tx = m.x - B.cx - s * g.qx;
        ty = m.y - B.cy - s * g.qy;
        apply(false);
        return;
      }
      var dx = e.clientX - g.x0, dy = e.clientY - g.y0;
      g.hist.push({ x: e.clientX, y: e.clientY, t: e.timeStamp });
      if (g.hist.length > 6) g.hist.shift();
      if (!g.moved && Math.hypot(dx, dy) > TAP_MOVE) {
        g.moved = true;
        // 沒放大時：只有偏垂直的拖動才算「滑走關閉」；放大時：拖動看圖
        g.mode = s > 1 ? 'pan' : (Math.abs(dy) > Math.abs(dx) && motion?.gestures()!==false ? 'swipe' : 'none');
        if (g.mode==='swipe') {
          pickUp();
          g.tx0=tx;g.ty0=ty;g.s0=s;g.height=view().h;
          g.unit=stage.getBoundingClientRect().width/stage.offsetWidth || 1;
        }
      }
      if (!g.moved) return;
      if (g.mode === 'pan') {
        var L = limits(s);
        tx = soft2(g.tx0 + dx, L.x0, L.x1);
        ty = soft2(g.ty0 + dy, L.y0, L.y1);
        apply(false);
      } else if (g.mode === 'swipe') {
        var k = clamp(1 - Math.abs(dy) / (g.height * 0.6), 0, 1);
        tx=g.tx0+dx*.35/g.unit; ty=g.ty0+dy/g.unit; s=g.s0*(1-(1-k)*.12);
        target.style.transition = 'none';
        target.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + ty.toFixed(1) + 'px,0) scale(' + s.toFixed(4) + ')';
        setFade(k, false);
      }
    }
    // 拖過邊界時的阻力（像素版）
    function soft2(v, a, b) {
      if (v < a) return a - (a - v) * 0.35;
      if (v > b) return b + (v - b) * 0.35;
      return v;
    }
    function up(e) {
      if (!pts[e.pointerId]) return;
      delete pts[e.pointerId];
      if (closed || !g) return;
      var n = ids().length;
      if (g.kind === 'pinch') {
        if (n >= 2) { startPinch(); return; }
        // 剩一根指頭時接著拖，不要跳
        settle(true);
        if (n === 1) { var k = ids()[0]; g = { kind: 'one', x0: pts[k].x, y0: pts[k].y, tx0: tx, ty0: ty, t0: e.timeStamp, moved: true, mode: s > 1 ? 'pan' : 'none', hist: [] }; }
        else g = null;
        return;
      }
      if (n > 0) return;
      var gg = g; g = null;
      if (gg.mode === 'swipe') {
        var h = gg.hist, v = 0;
        if (h.length>1 && e.timeStamp-h[h.length-1].t<100) {
          const b=h[h.length-1],a=h.find(p=>b.t-p.t<95);
          v=(b.y-a.y)/Math.max(5,b.t-a.t);
        }
        const dy=e.clientY-gg.y0;
        if (motion?.gestures()!==false && Math.sign(dy)*v>-.45 &&
            (Math.abs(dy)>CLOSE_DIST || (Math.sign(dy)*v>CLOSE_SPEED && Math.abs(dy)>30))) {
          flyAway(dy>=0?1:-1); return;
        }
        const velocity=motion?.release(v,-ty*gg.unit,'refresh')||0;
        s=1;tx=ty=0;apply(true,velocity);setFade(1,true);
        return;
      }
      if (gg.mode === 'pan') { settle(true); return; }
      if (gg.moved) return;
      // 單擊或雙擊
      var now = e.timeStamp, x = e.clientX, y = e.clientY;
      if (canZoom && lastTap && now - lastTap.t < TAP_MS && Math.hypot(x - lastTap.x, y - lastTap.y) < 30) {
        clearTimeout(tapTimer); lastTap = null;
        pickUp();
        if (s > 1) { s = 1; tx = 0; ty = 0; apply(true); }
        else zoomAt(DOUBLE, x, y, true);
        return;
      }
      lastTap = { t: now, x: x, y: y };
      clearTimeout(tapTimer);
      // 放大時單擊不關閉（免得看細節時不小心關掉）；沒放大才算「點一下關閉」
      tapTimer = setTimeout(function () { lastTap = null; if (s === 1 && o.onTap) o.onTap(); }, canZoom ? TAP_MS : 0);
    }
    function flyAway(dir) {
      closed = true;
      if (stage.classList.contains('wm-linked') && o.onClose) {o.onClose();return;}
      var V = view();
      if (!reduce()) {
        const timing=time()+'ms '+(motion?.easing(0,true) || EASE);
        target.style.transition='transform '+timing+', opacity '+timing;
        target.style.transform = 'translate3d(' + tx.toFixed(1) + 'px,' + (dir * V.h).toFixed(1) + 'px,0) scale(' + s.toFixed(4) + ')';
        target.style.opacity = '0';
      }
      setFade(0, true);
      if (o.onClose) o.onClose();
    }
    function wheel(e) {
      if (!canZoom || closed) return;
      e.preventDefault();
      pickUp();
      var dz = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
      zoomAt(clamp(s * Math.exp(-dz * 0.0022), 1, MAX), e.clientX, e.clientY, false);
    }
    function key(e) {
      if (!canZoom || closed || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
      var r = stage.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (e.key === '+' || e.key === '=') { zoomAt(clamp(s * 1.5, 1, MAX), cx, cy, true); e.preventDefault(); }
      else if (e.key === '-' || e.key === '_') { zoomAt(clamp(s / 1.5, 1, MAX), cx, cy, true); e.preventDefault(); }
      else if (e.key === '0') { s = 1; tx = 0; ty = 0; apply(true); e.preventDefault(); }
    }
    function noGesture(e) { e.preventDefault(); }   // 舊版 iOS：別讓整頁跟著縮放
    function cancel(e) {
      if (pts[e.pointerId]) delete pts[e.pointerId];
      if (!ids().length && g && !closed) {
        g=null;settle(true);setFade(1,true);
      }
    }

    stage.addEventListener('pointerdown', down);
    stage.addEventListener('pointermove', move, { passive: false });
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', cancel);
    stage.addEventListener('lostpointercapture', cancel);
    stage.addEventListener('wheel', wheel, { passive: false });
    stage.addEventListener('gesturestart', noGesture);
    stage.addEventListener('gesturechange', noGesture);
    stage.addEventListener('dragstart', noGesture);
    var keyHost = o.keyTarget || stage.ownerDocument;
    keyHost.addEventListener('keydown', key);

    return {
      get scale() { return s; },
      reset: function () { s = 1; tx = 0; ty = 0; apply(true); setFade(1, true); },
      destroy: function () {
        closed = true; clearTimeout(tapTimer);
        stage.removeEventListener('pointerdown', down);
        stage.removeEventListener('pointermove', move);
        stage.removeEventListener('pointerup', up);
        stage.removeEventListener('pointercancel', cancel);
        stage.removeEventListener('lostpointercapture', cancel);
        stage.removeEventListener('wheel', wheel);
        stage.removeEventListener('gesturestart', noGesture);
        stage.removeEventListener('gesturechange', noGesture);
        stage.removeEventListener('dragstart', noGesture);
        keyHost.removeEventListener('keydown', key);
      }
    };
  }

  window.YWPinch = { attach: attach };
})();
