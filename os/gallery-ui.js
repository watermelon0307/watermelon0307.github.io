/* 心象美術館 — 情緒介面（IGUI）
 * 博物館展簽與樂譜的語言：細線、留白、襯線字、刻度弧與光點；不是儀表板。
 *   · 分類分頁＋24 項連成一條可橫向滑動的「譜」：慣性與吸附、指示線跟著手指走、目前分類錯落亮起
 *   · 數值：數字滾動計數、符號依數值變形（gallery-ui-glyphs.js）、刻度弧的光點沿弧移動
 *   · 情緒詳細抽屜：共享元素轉場（符號與數字飛到抽屜標題）、彈簧上滑、手勢下拉關閉、背景作品後退變暗
 *   · 抽屜裡的曲線：逐段描繪、資料點依序出現、拖曳讀值（細十字線＋浮動數值）、缺資料段灰色斜紋＋虛線
 *   · 作品上的節點／銘牌：平滑跟隨、左右兩欄不重疊、點了開抽屜；工具列與子選項列的指示線滑動
 *   · 減少動態（系統設定或美術館設定）：全部改成直接切換或簡短淡入
 * 由 gallery.js 呼叫 IGUI.attach(K)；所有動畫只動 transform／opacity。只改呈現，不改數值。
 */
(function () {
  'use strict';
  var GL = window.IGGlyph;
  var K = null, root = null, S = null, DEFS = [], GROUPS = [];
  var MQ = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };
  function reduce() { return MQ.matches || (root && root.classList.contains('a11y-reduce')); }
  var EASE = 'cubic-bezier(.22,1,.36,1)';
  // 測試用的慢動作倍率（只在檢查轉場時設定 window.__iguSlow；平常是 1）
  function slow() { return window.__iguSlow || 1; }
  var GSHORT = { basic: 'Primary', social: 'Social', mind: 'Mind', think: 'Thought', life: 'Vital', axis: 'Axes' };
  var GEN = GSHORT;
  // PART 03：每一項的藝術形態（全局軸寫它控制什麼）
  var ART = ['向外綻放的暖金色光學花瓣', '藍紫色垂落玻璃', '深紅銳利切面', '瞬間展開的光學稜鏡', '舒展的半透明絲帶', '向外飄散的透明碎片', '相互交錯的光波', '相互嵌合的雙重結構', '層層沉積的年輪紋理', '圓潤的半透明包覆層', '向上生長的立體晶柱', '交疊而不規則的細緻曲面', '相互壓縮的金屬薄片', '分岔與延伸的探索性光帶', '向內迴旋的鏡面結構', '聚集於中心的光學環體', '不規則生成的虹彩碎晶', '逐漸沉降的霧面柔軟形體', '持續躍動的暖色液滴', '邊界柔化的半透明霧層', '飽滿圓潤的珍珠曲面', '整體色溫與色彩傾向', '動畫速度與粒子活動', '對稱性、形變幅度與運動規律'];
  function cap(s) { s = String(s || '').toLowerCase(); return s.charAt(0).toUpperCase() + s.slice(1); }
  function esc(s) { return K ? K.esc(s) : String(s); }
  function $(id) { return document.getElementById(id); }
  function cl(x, a, b) { return x < a ? a : x > b ? b : x; }
  var RC = { src: null, v: [] };
  // 回放時的數值是插值出來的小數：一律四捨五入成整數再顯示（數值列、銘牌、抽屜都從這裡取）
  function vals() {
    if (K && K.disp) { if (RC.src !== K.disp) { RC.src = K.disp; RC.v = K.disp.map(function (x) { return Math.round(x || 0); }); } return RC.v; }
    return (S && S.snap && S.snap.values) || [];
  }
  function layout() { return (root && root.getAttribute('data-atl-lay')) || 'bottom'; }
  function lightLab() { return !!S && !!S.day && (S.hall === 'conservatory' || S.hall === 'galaxy'); }
  function lightDrawer() { return !!S && !!S.day && (S.hall === 'conservatory' || S.hall === 'galaxy'); }
  function colOf(i, light) { var d = DEFS[i]; if (!d) return '#fff'; return GL ? GL.legible(d.c, !!light) : d.c; }
  // 根元素被外殼縮放（bridge.js 用 transform）：把螢幕座標換回 390×844 的座標
  function scale() { var r = root.getBoundingClientRect(); return r.width / (root.offsetWidth || 390) || 1; }
  function rectIn(el) { var r0 = root.getBoundingClientRect(), r = el.getBoundingClientRect(), k = r0.width / (root.offsetWidth || 390) || 1; return { x: (r.left - r0.left) / k, y: (r.top - r0.top) / k, w: r.width / k, h: r.height / k }; }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, parent) { var e = document.createElementNS(SVGNS, tag); if (attrs) Object.keys(attrs).forEach(function (k) { e.setAttribute(k, attrs[k]); }); if (parent) parent.appendChild(e); return e; }
  function dirIcon(d) {
    var p = d === 'up' ? 'M2 8.5L6 4.5L10 8.5' : d === 'down' ? 'M2 3.5L6 7.5L10 3.5' : 'M2 6H10';
    return '<svg class="igu-dir d-' + d + '" viewBox="0 0 12 12" aria-hidden="true"><path d="' + p + '"/></svg>';
  }
  function dirOf(i) { var d = S.snap && S.snap.dir ? S.snap.dir[i] : 'flat'; return d === 'up' || d === 'down' ? d : 'flat'; }
  var DIRZH = { up: '比上一筆高', down: '比上一筆低', flat: '和上一筆差不多' };

  // ================= 補間：符號依數值變形 =================
  var TW = { cur: [], tgt: [], reg: {}, raf: 0, last: 0 };
  function reg(i, el) { (TW.reg[i] = TW.reg[i] || []).push(el); if (TW.cur[i] != null && GL) GL.paint(el, i, TW.cur[i], el._col || colOf(i)); }
  function unreg(el) { Object.keys(TW.reg).forEach(function (k) { TW.reg[k] = TW.reg[k].filter(function (e) { return e !== el && e.isConnected; }); }); }
  function target(i, v, instant) {
    if (TW.cur[i] == null || instant || reduce()) { TW.cur[i] = v; TW.tgt[i] = v; paintI(i); return; }
    TW.tgt[i] = v; if (!TW.raf) { TW.last = performance.now(); TW.raf = requestAnimationFrame(twTick); }
  }
  function paintI(i) { var l = TW.reg[i]; if (!l || !GL) return; for (var k = 0; k < l.length; k++) if (l[k].isConnected) GL.paint(l[k], i, TW.cur[i], l[k]._col); }
  function twTick(now) {
    var dt = Math.max(0, Math.min(0.05, (now - TW.last) / 1000)) / slow(); TW.last = now;
    var a = 1 - Math.exp(-dt / 0.13), busy = false;
    for (var i = 0; i < TW.tgt.length; i++) {
      if (TW.tgt[i] == null) continue;
      var d = TW.tgt[i] - TW.cur[i];
      if (Math.abs(d) < 0.0015) { if (d !== 0) { TW.cur[i] = TW.tgt[i]; paintI(i); } continue; }
      TW.cur[i] += d * a; paintI(i); busy = true;
    }
    TW.raf = busy ? requestAnimationFrame(twTick) : 0;
  }

  // ================= 數字滾動 =================
  var DIG = '<span class="od-r">' + '0123456789'.split('').map(function (d) { return '<i>' + d + '</i>'; }).join('') + '</span>';
  function odo(el, str, instant) {
    if (!el) return;
    str = String(str);
    var chars = str.split(''), sig = chars.map(function (c) { return /\d/.test(c) ? '#' : c; }).join('');
    if (el._sig !== sig) {
      el.innerHTML = '<span class="ig-sr"></span>' + chars.map(function (c) { return /\d/.test(c) ? '<span class="od-c" aria-hidden="true">' + DIG + '</span>' : '<span class="od-s" aria-hidden="true">' + esc(c) + '</span>'; }).join('');
      el._sig = sig; el._cols = el.querySelectorAll('.od-r'); el._sr = el.firstChild; instant = true;
    }
    var ds = chars.filter(function (c) { return /\d/.test(c); }).map(Number), rm = instant || reduce();
    for (var k = 0; k < el._cols.length; k++) {
      var col = el._cols[k]; if (col._d === ds[k]) continue;
      col.style.transition = rm || col._d == null ? 'none' : '';
      col.style.transitionDelay = rm ? '' : (k * 38) + 'ms';
      col.style.transform = 'translateY(' + (-ds[k] * 10) + '%)';
      col._d = ds[k];
    }
    if (el._sr && el._sr.textContent !== str) el._sr.textContent = str;
  }

  // ================= 數值文字（六種樣式） =================
  function valStr(v) {
    var st = S.style;
    if (st === 'percent') return String(Math.round(v));
    if (st === 'text' || st === 'none') return '';
    return (v / 100).toFixed(2);
  }
  function bandIdx(v) { return v < 20 ? 0 : v < 40 ? 1 : v < 60 ? 2 : v < 80 ? 3 : 4; }

  // ================= 分類分頁＋數值譜 =================
  var ST = { sig: '', items: {}, groups: [], box: null, cats: null, ind: null, tabs: {}, cat: null, prog: null, anim: 0, user: false, lastScroll: 0, built: false };
  function full() { return layout() === 'bottom'; }
  function paintCats() {
    var box = $('igcats'); if (!box) return;
    if (!ST.cats || ST.cats !== box || !box.querySelector('.igu-ind')) {
      box.classList.add('igu-cats');
      box.setAttribute('role', 'tablist');
      box.innerHTML = GROUPS.map(function (g) { return '<button class="ig-cat" role="tab" data-g="cat" data-v="' + g.key + '" aria-selected="false"><span class="zh">' + esc(g.zh) + '</span><small>' + esc(GSHORT[g.key] || g.en) + '</small></button>'; }).join('') + '<i class="igu-ind" aria-hidden="true"><b></b></i>';
      ST.cats = box; ST.ind = box.querySelector('.igu-ind'); ST.tabs = {};
      [].forEach.call(box.querySelectorAll('.ig-cat'), function (b) { ST.tabs[b.getAttribute('data-v')] = b; });
      ST.cat = null;
    }
    if (!full()) markCat(S.cat, true);
  }
  function markCat(key, move) {
    Object.keys(ST.tabs).forEach(function (k) { var on = k === key; ST.tabs[k].classList.toggle('on', on); ST.tabs[k].setAttribute('aria-selected', on); });
    if (move) indAt(GROUPS.map(function (g) { return g.key; }).indexOf(key), !reduce());
  }
  // 指示線停在第 f 個分頁（可以是小數：在兩個分頁之間）
  function indAt(f, smooth) {
    if (!ST.ind || f < 0) return;
    var keys = GROUPS.map(function (g) { return g.key; }), a = Math.floor(f), b = Math.min(keys.length - 1, a + 1), t = f - a;
    var ta = ST.tabs[keys[a]], tb = ST.tabs[keys[b]]; if (!ta || !tb) return;
    var xa = ta.offsetLeft + 10, wa = ta.offsetWidth - 20, xb = tb.offsetLeft + 10, wb = tb.offsetWidth - 20;
    var x = xa + (xb - xa) * t, w = wa + (wb - wa) * t;
    ST.ind.style.transition = smooth ? '' : 'none';
    ST.ind.style.transform = 'translateX(' + x.toFixed(1) + 'px) scaleX(' + (w / 100).toFixed(4) + ')';
    ST.ind.querySelector('b').style.transform = 'scaleX(' + (100 / Math.max(1, w)).toFixed(4) + ')';
    // 分頁列放不下時，讓目前的分頁留在畫面內
    var bx = ST.cats, mid = x + w / 2, want = cl(mid - bx.clientWidth / 2, 0, bx.scrollWidth - bx.clientWidth);
    if (Math.abs(bx.scrollLeft - want) > 1) { if (smooth && !reduce() && bx.scrollTo) bx.scrollTo({ left: want, behavior: 'smooth' }); else bx.scrollLeft = want; }
  }

  function itemHtml(i, k) {
    var d = DEFS[i], c = colOf(i), st = S.style;
    var vv = st === 'text' ? '<span class="vv igu-band"><b></b><i class="igu-steps" aria-hidden="true"><s></s><s></s><s></s><s></s><s></s></i></span>'
      : st === 'none' ? '' : '<span class="vv"><span class="od"></span>' + (st === 'percent' ? '<small class="pc">%</small>' : '') + '<span class="igu-dw"></span></span>';
    return '<button class="ig-val igu-it" data-g="val" data-v="' + i + '" style="--c:' + d.c + ';--cl:' + c + ';--k:' + k + '">' +
      '<span class="ig-star"></span><span class="nm">' + esc(d.zh) + '</span>' + vv + '<span class="en">' + esc(cap(d.en)) + '</span></button>';
  }
  function buildStrip(sig) {
    var box = $('igvals'), F = full(), anim = !reduce() && ST.built;
    box.classList.add('igu-strip'); box.classList.toggle('igu-full', F);
    box.setAttribute('role', 'group'); box.setAttribute('aria-label', '24 項角色模擬狀態');
    root.setAttribute('data-igu-style', S.style);
    var h = '';
    if (F) {
      h = GROUPS.map(function (g, gi) {
        var k = 0;
        return '<div class="igu-grp" data-grp="' + g.key + '" role="group" aria-label="' + esc(g.zh) + '">' + DEFS.map(function (d, i) { return d.g === g.key ? itemHtml(i, k++) : ''; }).join('') + '</div>' + (gi < GROUPS.length - 1 ? '<i class="igu-bar" aria-hidden="true"></i>' : '');
      }).join('') + '<div class="igu-end" aria-hidden="true"><i></i><span>24 項<br><em>角色模擬參數</em></span></div>';
    } else {
      var k2 = 0;
      h = DEFS.map(function (d, i) { return d.g === S.cat ? itemHtml(i, k2++) : ''; }).join('');
    }
    box.innerHTML = h;
    ST.items = {}; ST.groups = [].slice.call(box.querySelectorAll('.igu-grp'));
    [].forEach.call(box.querySelectorAll('.igu-it'), function (b) {
      var i = +b.getAttribute('data-v'), g = GL ? GL.svg(i, (vals()[i] || 0) / 100, colOf(i), { dial: S.style !== 'none' && S.style !== 'plaque' }) : null;
      if (g) { g._col = colOf(i); b.querySelector('.ig-star').appendChild(g); reg(i, g); }
      ST.items[i] = { el: b, gl: g, od: b.querySelector('.od'), band: b.querySelector('.igu-band b'), steps: b.querySelectorAll('.igu-steps s'), dw: b.querySelector('.igu-dw') };
    });
    ST.sig = sig; ST.built = true;
    if (anim) { box.classList.remove('igu-enter'); void box.offsetWidth; box.classList.add('igu-enter'); clearTimeout(ST.enT); ST.enT = setTimeout(function () { box.classList.remove('igu-enter'); }, 1200); }
    if (!box._igu) {
      box._igu = 1;
      box.addEventListener('scroll', onStripScroll, { passive: true });
      // 手指一碰就停下程式捲動，交給使用者（慣性與吸附由瀏覽器的 scroll-snap 處理）
      box.addEventListener('pointerdown', function () { stopAnim(); ST.user = true; }, { passive: true });
      box.addEventListener('wheel', function () { stopAnim(); ST.user = true; }, { passive: true });
      mouseDrag(box);
    }
    if (F) { ST.cat = null; requestAnimationFrame(function () { jumpCat(S.cat, false); }); }
  }
  function paintVals() {
    if (!S || !S.snap) return;
    var box = $('igvals'); if (!box) return;
    var sig = S.style + '|' + layout() + '|' + (full() ? '*' : S.cat) + '|' + DEFS.length;
    if (sig !== ST.sig || !box.querySelector('.igu-it')) buildStrip(sig);
    var v = vals(), instant = !ST.seen || !!K.disp;
    ST.seen = true;
    Object.keys(ST.items).forEach(function (k) {
      var i = +k, it = ST.items[i], x = v[i] || 0, d = DEFS[i];
      target(i, x / 100, instant);
      if (it.od) odo(it.od, valStr(x), instant);
      if (it.band) { var bt = K.WS.band(x); if (it.band.textContent !== bt) it.band.textContent = bt; var bi = bandIdx(x); for (var s = 0; s < it.steps.length; s++) it.steps[s].classList.toggle('on', s <= bi); }
      if (it.dw) { var dd = K.disp ? 'flat' : dirOf(i); if (it.dw._d !== dd) { it.dw.innerHTML = dirIcon(dd); it.dw._d = dd; } }
      it.el.classList.toggle('on', S.sel === i);
      it.el.setAttribute('aria-label', d.zh + '，' + (S.style === 'percent' ? x + '%' : (x / 100).toFixed(2)) + '，' + K.WS.band(x) + (K.disp ? '' : '，' + DIRZH[dirOf(i)]));
      it.el.setAttribute('aria-pressed', S.sel === i);
    });
    if (full()) {
      if (ST.cat !== S.cat) jumpCat(S.cat, ST.cat != null);
    } else markCat(S.cat, true);
    refreshLabels(); prefetch();
  }
  // 譜上第 i 個分類的起點（捲到最後幾組時受最大捲動量限制）
  function grpX(gi) { var box = $('igvals'), g = ST.groups[gi]; if (!g) return 0; return Math.min(box.scrollWidth - box.clientWidth, Math.max(0, g.offsetLeft - 16)); }
  function progress() {
    var box = $('igvals'), x = box.scrollLeft, n = ST.groups.length; if (!n) return 0;
    for (var gi = 0; gi < n - 1; gi++) { var a = grpX(gi), b = grpX(gi + 1); if (x <= b + 0.5) return gi + (b > a ? cl((x - a) / (b - a), 0, 1) : 0); }
    return n - 1;
  }
  function onStripScroll() {
    if (!full() || !ST.groups.length) return;
    var f = progress(); indAt(f, false);
    var gi = Math.round(f), key = GROUPS[gi] && GROUPS[gi].key;
    if (key && !ST.anim) {
      if (key !== S.cat || ST.cat !== key) { S.cat = key; ST.cat = key; activate(key); if (K.onCat) K.onCat(key); }
    }
  }
  function activate(key) {
    markCat(key, false);
    ST.groups.forEach(function (g) { g.classList.toggle('on', g.getAttribute('data-grp') === key); });
  }
  // 程式捲動：臨界阻尼的彈簧（比瀏覽器的 smooth 更柔，結束時剛好停在吸附點）
  function stopAnim() { if (ST.anim) { cancelAnimationFrame(ST.anim); ST.anim = 0; $('igvals').classList.remove('igu-prog'); } }
  function jumpCat(key, animate) {
    var gi = GROUPS.map(function (g) { return g.key; }).indexOf(key); if (gi < 0) return;
    var box = $('igvals'), to = grpX(gi);
    ST.cat = key; S.cat = key; activate(key); stopAnim();
    if (!animate || reduce() || Math.abs(box.scrollLeft - to) < 1) { box.scrollLeft = to; indAt(gi, animate && !reduce()); return; }
    box.classList.add('igu-prog');
    var x = box.scrollLeft, v = 0, last = performance.now(), k = 170, c = 2 * Math.sqrt(k) * 1.0;
    (function step(now) {
      var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)) / slow(); last = now;
      var a = -k * (x - to) - c * v; v += a * dt; x += v * dt;
      if (Math.abs(x - to) < 0.4 && Math.abs(v) < 8) { box.scrollLeft = to; ST.anim = 0; box.classList.remove('igu-prog'); indAt(gi, false); return; }
      box.scrollLeft = x; indAt(progress(), false);
      ST.anim = requestAnimationFrame(step);
    })(last);
    ST.anim = ST.anim || 1;
  }
  // 桌面滑鼠也能拖曳譜（觸控交給原生捲動）
  function mouseDrag(box) {
    var d = null;
    box.addEventListener('pointerdown', function (e) { if (e.pointerType !== 'mouse' || e.button !== 0) return; d = { x: e.clientX, s: box.scrollLeft, moved: false, v: 0, t: performance.now(), lx: e.clientX }; });
    window.addEventListener('pointermove', function (e) {
      if (!d) return; var dx = (e.clientX - d.x) / scale();
      if (!d.moved && Math.abs(dx) > 5) { d.moved = true; box.classList.add('igu-drag'); }
      if (d.moved) { box.scrollLeft = d.s - dx; var now = performance.now(); d.v = ((e.clientX - d.lx) / scale()) / Math.max(1, now - d.t); d.t = now; d.lx = e.clientX; }
    });
    window.addEventListener('pointerup', function () {
      if (!d) return; var was = d.moved, v = d.v; d = null; box.classList.remove('igu-drag');
      if (was) { box._noclick = performance.now(); if (Math.abs(v) > 0.2) box.scrollBy({ left: -v * 260, behavior: reduce() ? 'auto' : 'smooth' }); }
    });
    box.addEventListener('click', function (e) { if (box._noclick && performance.now() - box._noclick < 60) { e.stopPropagation(); e.preventDefault(); } }, true);
  }
  // 讓某一項出現在畫面內（點作品上的節點、3D 點選時）
  function reveal(i) {
    var it = ST.items[i]; if (!it) return;
    if (full()) { if (DEFS[i].g !== S.cat || !inView(it.el)) jumpCat(DEFS[i].g, true); }
    else if (DEFS[i].g !== S.cat) { S.cat = DEFS[i].g; paintVals(); }
  }
  function inView(el) { var box = $('igvals'); var x = el.offsetLeft - box.scrollLeft; return x >= 0 && x + el.offsetWidth <= box.clientWidth + 1; }

  // ================= 工具列與子選項列 =================
  var TL = { hall: null };
  function paintTools(H) {
    var box = $('igtools'); if (!box || !H) return;
    box.classList.add('igu-tools');
    if (TL.hall !== H.k || box.children.length !== (H.tools || []).length) {
      TL.hall = H.k;
      box.innerHTML = (H.tools || []).map(function (t) { return '<button class="ig-tool" data-g="tool" data-v="' + t[0] + '" aria-pressed="false"><span>' + esc(t[1]) + '</span><i class="igu-lit" aria-hidden="true"></i></button>'; }).join('');
    }
    [].forEach.call(box.querySelectorAll('.ig-tool'), function (b) {
      var k = b.getAttribute('data-v'), on = k === 'auto' ? !!S.tools.auto : k === 'explode' ? S.mode === 'explode' : k === 'shuffle' ? S.mode === 'shuffle' : !!S.tools[k];
      if (b.classList.contains('on') !== on) b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
    });
  }
  // 收藏鍵按下去的一瞬：星形描一圈光
  function flashTool(k) { var b = document.querySelector('#igtools [data-v="' + k + '"]'); if (!b || reduce()) return; b.classList.remove('flash'); void b.offsetWidth; b.classList.add('flash'); setTimeout(function () { b.classList.remove('flash'); }, 900); }
  var SUBX = {};
  function subPost() {
    var box = $('igsub'); if (!box) return;
    box.classList.add('igu-sub');
    if (!box.classList.contains('on')) return;
    var rows = {};
    [].forEach.call(box.querySelectorAll('.ig-subc[data-k]'), function (b) { var k = b.getAttribute('data-k'); (rows[k] = rows[k] || []).push(b); });
    Object.keys(rows).forEach(function (k) {
      var on = rows[k].filter(function (b) { return b.classList.contains('on'); })[0]; if (!on) return;
      var ind = document.createElement('i'); ind.className = 'igu-subind'; ind.setAttribute('aria-hidden', 'true'); box.appendChild(ind);
      var x = on.offsetLeft + 13, w = on.offsetWidth - 26, key = (box.getAttribute('data-k') || '') + ':' + k, prev = SUBX[key];
      ind.style.transition = 'none';
      ind.style.transform = 'translateX(' + (prev ? prev[0] : x) + 'px) scaleX(' + ((prev ? prev[1] : w) / 100) + ')';
      SUBX[key] = [x, w];
      if (prev && (prev[0] !== x || prev[1] !== w) && !reduce()) { void ind.offsetWidth; ind.style.transition = ''; ind.style.transform = 'translateX(' + x + 'px) scaleX(' + (w / 100) + ')'; }
    });
  }

  // ================= 作品上的節點／銘牌 =================
  var LB = { mode: 'whole', els: {}, svg: null, last: 0, side: {} };
  function labelsMode(m) {
    LB.mode = m || 'whole';
    var b = $('iglabels'); if (!b) return;
    b.classList.add('igu-labels');
    b.classList.toggle('on', true);
    b.setAttribute('data-mode', LB.mode);
  }
  function labStyle() { return S.style; }
  function labInner(i) {
    var d = DEFS[i], v = Math.round(vals()[i] || 0), st = labStyle(), num = st === 'percent' ? v + '<small>%</small>' : st === 'text' ? esc(K.WS.band(v)) : st === 'none' ? '' : (v / 100).toFixed(2);
    if (st === 'plaque') return '<span class="pl-en">' + esc(cap(d.en)) + '</span><span class="pl-r"><b>' + esc(d.zh) + '</b><em>' + num + '</em></span>';
    return '<b>' + esc(d.zh) + '</b>' + (num !== '' ? '<em>' + num + '</em>' : '');
  }
  function wantLabels(list) {
    var m = LB.mode;
    if (m === 'whole') {
      if (!full() || S.style === 'none' || !S.snap) return [];
      if (root.querySelector('.mid-plaque.on')) return [];
      if (root.querySelector('.igd')) return [];   // 時間回放的控制列在作品下緣
      return list.filter(function (o) { return DEFS[o.i] && DEFS[o.i].g === S.cat; });
    }
    return list.filter(function (o) { return !!DEFS[o.i]; });
  }
  function drawLabels(list) {
    var b = $('iglabels'); if (!b || !S || !S.snap) return;
    if (!b.classList.contains('igu-labels')) labelsMode(LB.mode);
    var now = performance.now(), dt = Math.max(0, Math.min(0.1, (now - (LB.last || now)) / 1000)) || 0.016; LB.last = now;
    var want = wantLabels(list), W2 = b.clientWidth || 390, H2 = b.clientHeight || 470, cx = W2 / 2, rm = reduce();
    if (!LB.svg || !LB.svg.isConnected) { b.innerHTML = ''; LB.els = {}; LB.svg = sv('svg', { class: 'igu-leads', 'aria-hidden': 'true' }, b);
      // 引線遮罩：角色名牌那一塊不讓線穿過
      var df = sv('defs', null, LB.svg), mk = sv('mask', { id: 'igu-lm', maskUnits: 'userSpaceOnUse', x: '-20', y: '-20', width: '800', height: '1200' }, df);
      sv('rect', { x: '-20', y: '-20', width: '800', height: '1200', fill: '#fff' }, mk); LB.cm = sv('rect', { x: '0', y: '0', width: '0', height: '0', fill: '#000', rx: '6' }, mk);
      LB.svg.style.mask = 'url(#igu-lm)'; LB.svg.style.webkitMask = 'url(#igu-lm)'; LB.geo = null; }
    var keep = {}, ex = LB.mode !== 'whole', sty = labStyle();
    // 版面的上下界：左欄避開角色名牌，右欄避開聲音鍵，下緣避開子選項列與提示
    // 版面量測（會觸發樣式計算）每 400ms 才重量一次，不在每一幀做
    if (!LB.geo || now - LB.geo.t > 400) {
      var st = $('igstage'), stT = st ? st.offsetTop : 64, capEl = $('igcap');
      [].forEach.call(Object.keys(LB.els), function (k) { var Lk = LB.els[k]; Lk.w = Lk.el.offsetWidth || Lk.w; Lk.h = Lk.el.offsetHeight || Lk.h; var cc = colOf(+k, lightLab()); if (Lk.cc !== cc) { Lk.cc = cc; Lk.el.style.setProperty('--c', cc); Lk.g.style.setProperty('--c', cc); } });
      if (LB.cm && capEl && capEl.offsetHeight) { var cw = 0; [].forEach.call(capEl.children, function (c) { cw = Math.max(cw, c.offsetWidth); }); LB.cm.setAttribute('x', capEl.offsetLeft - 6); LB.cm.setAttribute('y', capEl.offsetTop - stT - 4); LB.cm.setAttribute('width', cw + 14); LB.cm.setAttribute('height', capEl.offsetHeight + 8); }
      LB.geo = { t: now, capB: capEl && capEl.offsetHeight && getComputedStyle(capEl).opacity !== '0' ? capEl.offsetTop + capEl.offsetHeight - stT + 10 : 40, subOn: !!root.querySelector('#igsub.on') };
    }
    var capB = LB.geo.capB, subOn = LB.geo.subOn, YMAXv = H2 - (subOn ? 70 : 34), YL = ex ? 34 : Math.max(48, capB + 16), YR = ex ? 34 : 116;
    var GAP = ex ? (sty === 'plaque' ? 24 : 22) : sty === 'plaque' ? 46 : 30;
    var pts = [];
    want.forEach(function (o) {
      var ok = o.z <= 1 && o.x > -0.1 && o.x < 1.1 && o.y > -0.1 && o.y < 1.1;
      if (!ok) return;
      var ax = o.x * W2, ay = o.y * H2, prev = LB.side[o.i];
      // 換邊要越過中線一段距離才換（不會在中線附近來回跳）
      var side = prev ? (prev < 0 ? (ax > cx + 26 ? 1 : -1) : (ax < cx - 26 ? -1 : 1)) : (ax < cx ? -1 : 1);
      // 節點落在自己那一欄的文字範圍裡（引線會穿過字）：換到對側欄
      var wE = (LB.els[o.i] && LB.els[o.i].w) || 84;
      if (side < 0 && ax < 12 + wE + 22 && ax < W2 - 12 - wE - 22) side = 1;
      else if (side > 0 && ax > W2 - 12 - wE - 22 && ax > 12 + wE + 22) side = -1;
      pts.push({ i: o.i, ax: ax, ay: ay, side: side });
    });
    var nL = pts.filter(function (p) { return p.side < 0; }).length, nR = pts.length - nL;
    if (Math.abs(nL - nR) > 1) {
      var from = nL > nR ? -1 : 1, mv = Math.floor(Math.abs(nL - nR) / 2);
      pts.filter(function (p) { return p.side === from; }).sort(function (a, c) { return from < 0 ? c.ax - a.ax : a.ax - c.ax; }).slice(0, mv).forEach(function (p) { p.side = -from; });
    }
    [-1, 1].forEach(function (side) {
      var col = pts.filter(function (p) { return p.side === side; }).sort(function (a, c) { return a.ay - c.ay; }), YMIN = side < 0 ? YL : YR;
      // 一欄放不下時把間距收緊（不讓銘牌掉出舞台、壓到子選項列）
      var gp = col.length > 1 ? Math.min(GAP, (YMAXv - YMIN) / (col.length - 1)) : GAP, lo = YMIN, hi = YMAXv;
      col.forEach(function (p, j) { p.y = Math.max(lo, p.ay); if (j) p.y = Math.max(p.y, col[j - 1].y + gp); });
      for (var j = col.length - 1; j >= 0; j--) { var lim = j === col.length - 1 ? hi : col[j + 1].y - gp; if (col[j].y > lim) col[j].y = lim; }
    });
    var a = rm ? 1 : 1 - Math.exp(-dt * 11);
    pts.forEach(function (p) {
      keep[p.i] = 1; LB.side[p.i] = p.side;
      var L = LB.els[p.i];
      if (!L) {
        var el = document.createElement('button'); el.className = 'igu-lb'; el.setAttribute('data-g', 'val'); el.setAttribute('data-v', p.i); el.type = 'button';
        el.style.setProperty('--c', colOf(p.i, lightLab())); el.setAttribute('aria-label', DEFS[p.i].zh + ' ' + ((vals()[p.i] || 0) / 100).toFixed(2));
        el.innerHTML = labInner(p.i); b.appendChild(el);
        var g = sv('g', { class: 'igu-ld' }, LB.svg); g.style.setProperty('--c', colOf(p.i, lightLab()));
        var ln = sv('path', { class: 'ln' }, g), ring = sv('circle', { class: 'rg', r: '3.4' }, g), dot = sv('circle', { class: 'dt', r: '1.15' }, g);
        var spk = sv('circle', { class: 'spk', r: '6.6' }, g);
        L = LB.els[p.i] = { el: el, g: g, ln: ln, ring: ring, dot: dot, spk: spk, w: el.offsetWidth || 70, h: el.offsetHeight || 20, x: null, y: null, ax: p.ax, ay: p.ay, txt: el.innerHTML, sty: sty };
        requestAnimationFrame(function () { el.classList.add('in'); g.classList.add('in'); });
      }
      if (L.sty !== sty) { L.el.innerHTML = labInner(p.i); L.sty = sty; L.w = L.el.offsetWidth || L.w; }
      var tx = p.side < 0 ? 12 : W2 - 12 - L.w, ty = p.y - L.h / 2;
      if (L.x == null) { L.x = tx; L.y = ty; L.ax = p.ax; L.ay = p.ay; }
      L.x += (tx - L.x) * a; L.y += (ty - L.y) * a; L.ax += (p.ax - L.ax) * Math.min(1, a * 1.6); L.ay += (p.ay - L.ay) * Math.min(1, a * 1.6);
      L.el.style.transform = 'translate3d(' + L.x.toFixed(1) + 'px,' + L.y.toFixed(1) + 'px,0)';
      L.el.classList.toggle('on', S.sel === p.i);
      L.el.classList.toggle('r', p.side > 0);
      var ey = L.y + L.h / 2, ex1 = p.side < 0 ? L.x + L.w + 5 : L.x - 5, ex2 = ex1 + (p.side < 0 ? 12 : -12);
      L.ln.setAttribute('d', 'M' + ex1.toFixed(1) + ' ' + ey.toFixed(1) + 'H' + ex2.toFixed(1) + 'L' + L.ax.toFixed(1) + ' ' + L.ay.toFixed(1));
      L.ring.setAttribute('cx', L.ax.toFixed(1)); L.ring.setAttribute('cy', L.ay.toFixed(1)); L.dot.setAttribute('cx', L.ax.toFixed(1)); L.dot.setAttribute('cy', L.ay.toFixed(1));
      if (L.spk) { L.spk.setAttribute('cx', L.ax.toFixed(1)); L.spk.setAttribute('cy', L.ay.toFixed(1)); }
      L.g.classList.toggle('on', S.sel === p.i);
    });
    Object.keys(LB.els).forEach(function (k) {
      if (keep[k]) return; var L = LB.els[k]; delete LB.els[k];
      L.el.classList.remove('in'); L.g.classList.remove('in');
      setTimeout(function () { if (L.el.parentNode) L.el.remove(); if (L.g.parentNode) L.g.remove(); }, rm ? 0 : 320);
    });
  }
  function refreshLabels() { Object.keys(LB.els).forEach(function (k) { var L = LB.els[k], h = labInner(+k); if (L.txt !== h) { L.el.innerHTML = h; L.txt = h; L.w = L.el.offsetWidth || L.w; } }); }

  // 回放時：已打開的抽屜跟著回放的數值走（大數字、程度、變化、更新）
  function refreshDrawer() {
    if (!SH.open || SH.kind !== 'val' || !SH.el || VD.i < 0) return;
    var i = VD.i, v = vals()[i] || 0, el = SH.el;
    var big = el.querySelector('.igu-big .od'); if (big) odo(big, bigStr(v), true);
    var b = el.querySelector('.m-band'); if (b) b.textContent = K.WS.band(v);
    var dr = el.querySelector('.m-dir'); if (dr && K.disp && dr._p !== 1) { dr.innerHTML = dirIcon('flat') + '回放中'; dr._p = 1; } else if (dr && !K.disp && dr._p === 1) { dr.innerHTML = dirIcon(dirOf(i)) + esc(DIRZH[dirOf(i)]); dr._p = 0; }
    target(i, v / 100, true);
  }
  // ================= 抽屜：彈簧、手勢、背景後退 =================
  var SH = { y: 0, v: 0, raf: 0, h: 0, open: false, closing: false, full: false, label: '', kind: '' };
  function spring(to, v0, k, zeta, onStep, onDone) {
    cancelAnimationFrame(SH.raf);
    var y = SH.y, v = v0 || 0, c = 2 * Math.sqrt(k) * zeta, last = performance.now();
    (function step(now) {
      var dt = Math.max(0, Math.min(0.05, (now - last) / 1000)) / slow(); last = now;
      // 半隱式積分，分兩小步更穩定
      for (var s = 0; s < 4; s++) { var a = -k * (y - to) - c * v; v += a * dt / 4; y += v * dt / 4; }
      SH.y = y; SH.v = v; onStep(y);
      if (Math.abs(y - to) < 0.5 && Math.abs(v) < 12) { SH.y = to; SH.v = 0; onStep(to); SH.raf = 0; if (onDone) onDone(); return; }
      SH.raf = requestAnimationFrame(step);
    })(last);
  }
  function recede(p) {
    p = cl(p, 0, 1);
    var st = $('igstage'), cp = $('igcap'), lb = $('iglabels');
    var t = p > 0.001 ? 'translate3d(0,' + (-14 * p).toFixed(2) + 'px,0) scale(' + (1 - 0.06 * p).toFixed(4) + ')' : '';
    if (st) st.style.transform = t;
    if (cp) cp.style.opacity = p > 0.001 ? (1 - 0.65 * p).toFixed(3) : '';
    root.style.setProperty('--igu-rp', p.toFixed(3));
  }
  function applyY(y) {
    var sh = SH.el, dim = SH.dim; if (!sh) return;
    var ref = SH.full ? 48 : Math.max(1, SH.h), p = cl(1 - y / ref, 0, 1);
    sh.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px,0)';
    if (SH.full) sh.style.opacity = p.toFixed(3);
    // 兩段停點的抽屜：停在中段時作品也要明顯退後變暗（p 在中段只有 0.3 左右，加強一點）
    var pp = SH.full ? p : cl(p * 1.55, 0, 1);
    if (dim) dim.style.opacity = pp.toFixed(3);
    recede(pp);
  }
  function openSheet(html, label, isFull, o) {
    o = o || {};
    var wrap = $('igsheet'); clearTimeout(SH.closeT);
    var same = SH.open && !SH.closing && !wrap.hidden && SH.el && SH.el.isConnected && SH.full === !!isFull && !o.fresh;
    if (same) {
      var body = SH.el.querySelector('.ig-sbody');
      SH.el.setAttribute('aria-label', label || '');
      SH.el.className = 'ig-sheet' + (isFull ? ' full' : '') + (o.cls ? ' ' + o.cls : '');
      if (label === SH.label && SH.kind === (o.kind || '')) { body.innerHTML = html; return SH.el; }
      SH.label = label; SH.kind = o.kind || '';
      body.innerHTML = html; body.scrollTop = 0;
      if (!reduce() && body.animate) body.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 300, easing: EASE });
      return SH.el;
    }
    cancelAnimationFrame(SH.raf);
    wrap.hidden = false; wrap.className = 'ig-sheetwrap igu-sw';
    wrap.innerHTML = '<div class="ig-dim" data-g="close"></div><div class="ig-sheet' + (isFull ? ' full' : '') + (o.cls ? ' ' + o.cls : '') + '" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '">' +
      (isFull ? '<div class="igu-fhead"><button class="ig-ic" data-g="close" aria-label="關閉"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>' : '<div class="ig-grab" aria-hidden="true"><i></i></div>') +
      '<div class="ig-sbody">' + html + '</div></div>';
    SH.el = wrap.querySelector('.ig-sheet'); SH.dim = wrap.querySelector('.ig-dim'); SH.open = true; SH.closing = false; SH.full = !!isFull; SH.label = label; SH.kind = o.kind || '';
    SH.opener = document.activeElement && document.activeElement !== document.body ? document.activeElement : null;
    root.classList.add('igu-open');
    SH.h = SH.el.offsetHeight;
    // 情緒抽屜有兩段停點：先停在中段（作品還看得見），往上拉展開到全高
    SH.detent = o.kind === 'val';
    SH.rest = SH.detent ? Math.max(0, SH.h - Math.min(SH.h, 528)) : 0; SH.expanded = !SH.detent;
    SH.el.classList.toggle('igu-half', SH.detent);
    gesture(SH.el); trapKeys(wrap);
    if (reduce()) {
      SH.y = SH.rest; applyY(SH.rest);
      if (SH.el.animate) { SH.el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); SH.dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160 }); }
      setTimeout(function () { var f = SH.el && SH.el.querySelector('.ig-sbody'); if (f) f.focus && f.setAttribute('tabindex', '-1'); }, 0);
      return SH.el;
    }
    SH.y = isFull ? 48 : SH.h; applyY(SH.y);
    spring(SH.rest, 0, isFull ? 300 : 230, isFull ? 1 : 0.86, applyY);
    return SH.el;
  }
  function closeSheet(o) {
    o = o || {};
    var wrap = $('igsheet');
    if (wrap.hidden || !SH.open || SH.closing) return false;
    SH.closing = true; wrap.classList.add('out');
    var done = function () { SH.open = false; SH.closing = false; wrap.hidden = true; wrap.innerHTML = ''; wrap.classList.remove('out'); SH.el = null; SH.dim = null; root.classList.remove('igu-open'); recede(0); restoreFocus(); };
    if (o.fly !== false && SH.kind === 'val' && SH.vi != null) flyBack(SH.vi);
    if (reduce()) { if (SH.el && SH.el.animate) SH.el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }); clearTimeout(SH.closeT); SH.closeT = setTimeout(done, 120); return true; }
    var to = SH.full ? 60 : (SH.el ? SH.el.offsetHeight : SH.h) + 20; SH.rest = 0;
    spring(to, o.v || 0, SH.full ? 340 : 260, 1, applyY, done);
    // 保險：萬一動畫沒跑完（分頁被收起）
    clearTimeout(SH.closeT); SH.closeT = setTimeout(function () { if (SH.closing) { cancelAnimationFrame(SH.raf); done(); } }, 1400);
    return true;
  }
  // 手勢：跟手上下拖；放開時看速度與位置，停在「中段／全高」或關閉
  function setStop(y, v) {
    SH.rest = y; SH.expanded = y < 1;
    if (SH.el) SH.el.classList.toggle('igu-half', SH.detent && !SH.expanded);
    spring(y, v || 0, 250, 0.84, applyY);
  }
  function expandSheet(on) { if (SH.detent && SH.open && !SH.closing) setStop(on ? 0 : SH.hy(), 0); }
  SH.hy = function () { return Math.max(0, SH.h - Math.min(SH.h, 528)); };
  function gesture(sh) {
    if (SH.full) return;
    var body = sh.querySelector('.ig-sbody'), g = null;
    body.addEventListener('touchmove', function (e) { if (g && g.drag) e.preventDefault(); else if (g && body.scrollTop <= 0 && e.touches[0] && e.touches[0].clientY > g.ty) e.preventDefault(); }, { passive: false });
    body.addEventListener('touchstart', function (e) { if (g && e.touches[0]) g.ty = e.touches[0].clientY; }, { passive: true });
    // 滑鼠滾輪：在中段往下滾就展開
    body.addEventListener('wheel', function (e) { if (SH.detent && !SH.expanded && e.deltaY > 4) expandSheet(true); else if (SH.detent && SH.expanded && e.deltaY < -4 && body.scrollTop <= 0) expandSheet(false); }, { passive: true });
    var grab = sh.querySelector('.ig-grab');
    if (grab && SH.detent) grab.addEventListener('click', function () { expandSheet(!SH.expanded); });
    sh.addEventListener('pointerdown', function (e) {
      if (SH.closing || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (e.target.closest('input,select,textarea,.igu-chart,.igu-dnav,.igu-seg')) return;
      var onHead = !!e.target.closest('.ig-grab,.igu-dh');
      g = { id: e.pointerId, y0: e.clientY, x0: e.clientX, head: onHead, drag: false, s: [], ty: e.clientY };
    });
    sh.addEventListener('pointermove', function (e) {
      if (!g || e.pointerId !== g.id) return;
      var k = scale(), dy = (e.clientY - g.y0) / k, dx = (e.clientX - g.x0) / k;
      if (!g.drag) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;
        var vertical = Math.abs(dy) > Math.abs(dx) * 1.2;
        var up = dy < 0 && SH.detent && !SH.expanded;                       // 中段往上拉：展開
        var down = dy > 0 && (g.head || body.scrollTop <= 0);               // 往下拉：收回或關閉
        if (vertical && (up || down)) {
          g.drag = true; g.base = SH.y; cancelAnimationFrame(SH.raf); SH.raf = 0; g.y0 = e.clientY; dy = 0;
          try { sh.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
          sh.classList.add('igu-dragging');
        } else { g = null; return; }
      }
      var y = g.base + dy; if (y < 0) y = -Math.pow(-y, 0.72);
      SH.y = y; applyY(y);
      g.s.push([performance.now(), y]); if (g.s.length > 6) g.s.shift();
    });
    var end = function (e) {
      if (!g || e.pointerId !== g.id) return;
      var was = g.drag, s = g.s; g = null; sh.classList.remove('igu-dragging');
      if (!was) return;
      var v = 0; if (s.length > 1) { var a = s[0], b = s[s.length - 1]; v = (b[1] - a[1]) / Math.max(1, b[0] - a[0]) * 1000; }
      var hy = SH.detent ? SH.hy() : 0, proj = SH.y + v * 0.16;
      if (SH.detent) {
        // 停點：全高 0、中段 hy、關閉 SH.h。依「放開後會滑到哪裡」就近決定，快速下甩直接關閉
        var closeAt = hy + (SH.h - hy) * 0.42;
        if (v > 900 || proj > closeAt) { if (K.closeSheet) K.closeSheet({ v: v }); else closeSheet({ v: v }); }
        else if (proj < hy * 0.5 || v < -500) setStop(0, v);
        else setStop(hy, v);
      } else {
        if (SH.y > SH.h * 0.3 || v > 650) { if (K.closeSheet) K.closeSheet({ v: v }); else closeSheet({ v: v }); }
        else spring(0, v, 260, 0.82, applyY);
      }
    };
    sh.addEventListener('pointerup', end); sh.addEventListener('pointercancel', end);
  }
  // 焦點：打開時移進抽屜、Tab 在抽屜裡循環、關閉後回到原本點的那一項
  function trapKeys(wrap) {
    if (wrap._trap) return; wrap._trap = 1;
    wrap.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab' || !SH.el) return;
      var f = [].filter.call(SH.el.querySelectorAll('button,[href],input,select,textarea,[tabindex]:not([tabindex="-1"])'), function (x) { return !x.disabled && x.offsetParent !== null; });
      if (!f.length) return;
      var first = f[0], last = f[f.length - 1], cur = document.activeElement;
      if (e.shiftKey && (cur === first || !SH.el.contains(cur))) { last.focus(); e.preventDefault(); }
      else if (!e.shiftKey && (cur === last || !SH.el.contains(cur))) { first.focus(); e.preventDefault(); }
    });
  }
  function focusSheet() {
    if (!SH.el) return;
    var t = SH.el.querySelector('h2') || SH.el.querySelector('.ig-sbody');
    if (t) { t.setAttribute('tabindex', '-1'); try { t.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  }
  function restoreFocus() {
    var el = SH.opener; SH.opener = null;
    if (SH.vi != null && ST.items[SH.vi] && ST.items[SH.vi].el.isConnected) el = ST.items[SH.vi].el;
    if (el && el.isConnected && el.focus) { try { el.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
  }

  // ================= 快照歷史（抽屜曲線用）：一次讀完、先放快取，打開抽屜時曲線立刻就有 =================
  var HC = { key: '', hs: null, at: 0, p: null }, ORIGH = null;
  function pad14(n) { return String(Math.round(n)).padStart(14, '0'); }
  function fastHistory(cid, from, to) {
    // 直接用 getAll 一次讀出（狀態引擎的 history 用游標一筆一筆讀，資料多時在忙碌的頁面上很慢）；任何問題都退回 WarmthState.history
    return new Promise(function (res) {
      var done = false, fb = function () { if (done) return; done = true; (ORIGH || K.WS.history).call(K.WS, cid, from, to).then(res, function () { res([]); }); };
      try {
        var q = indexedDB.open('warmth-state');
        q.onerror = fb; q.onblocked = fb;
        q.onupgradeneeded = function () { try { q.transaction.abort(); } catch (e) { /* 略過 */ } fb(); };
        q.onsuccess = function () {
          var db = q.result;
          try {
            if (!db.objectStoreNames.contains('snaps')) { db.close(); fb(); return; }
            var r = db.transaction('snaps').objectStore('snaps').getAll(IDBKeyRange.bound(cid + '|' + pad14(from), cid + '|' + pad14(to)));
            r.onsuccess = function () { if (done) return; done = true; db.close(); res((r.result || []).filter(function (x) { return x && x.v && x.at >= from && x.at <= to; }).sort(function (a, b) { return a.at - b.at; })); };
            r.onerror = function () { db.close(); fb(); };
          } catch (e) { try { db.close(); } catch (er) { /* 略過 */ } fb(); }
        };
      } catch (e) { fb(); }
      setTimeout(fb, 4000);
    });
  }
  function hist7(force) {
    var cid = S.cid, key = cid + '|' + (S.snap ? S.snap.at : 0), now = Date.now();
    if (!force && HC.key === key && HC.hs && now - HC.at < 20e3) return Promise.resolve(HC.hs);
    if (!force && HC.key === key && HC.p) return HC.p;
    HC.key = key;
    HC.p = fastHistory(cid, now - 7 * 864e5, now + 1).then(function (hs) { if (HC.key === key) { HC.hs = hs; HC.at = Date.now(); HC.p = null; } return hs; });
    return HC.p;
  }
  var pfT = null;
  function prefetch() { clearTimeout(pfT); pfT = setTimeout(function () { if (S && S.cid && S.snap && !K.disp) hist7(); }, 900); }

  // ================= 情緒詳細抽屜 =================
  var VD = { i: -1, range: 24, hs: null };
  function groupOf(i) { return GROUPS.filter(function (g) { return g.key === DEFS[i].g; })[0] || {}; }
  // 來源字串（引擎內部的「心情潮汐 0.55」「−6（人設與近期事件）」）轉成人看得懂的名詞
  function srcName(t) {
    t = String(t || '').trim();
    var m = t.match(/[（(]([^）)]+)[）)]/);
    var base = t.replace(/[（(][^）)]*[）)]/g, '').replace(/[\s:：]*[−+\-]?\d+(\.\d+)?%?\s*$/, '').trim();
    if (!base && m) base = m[1];
    return base.replace(/[−+\-]?\d+(\.\d+)?%?/g, '').trim() || (m ? m[1] : '');
  }
  function srcNames(src) { var out = []; src.forEach(function (x) { var n = srcName(x); if (n && out.indexOf(n) < 0) out.push(n); }); return out; }
  function bigStr(v) { return S.style === 'percent' ? String(Math.round(v)) : (v / 100).toFixed(2); }
  function fmtDelta(d) { var a = Math.abs(Math.round(d)); return (d > 0 ? '＋' : '－') + (S.style === 'percent' ? a + '%' : (a / 100).toFixed(2)); }
  function drawerHtml(i) {
    var d = DEFS[i], v = vals()[i] || 0, src = (S.snap.sources && S.snap.sources[i]) || [], g = groupOf(i), dir = dirOf(i), light = lightDrawer();
    var names = srcNames(src);
    var sum = names.length
      ? esc(d.zh) + esc(K.WS.band(v)) + '，主要受' + esc(names.slice(0, 3).join('、')) + '的影響。'
      : '還沒有足夠的模擬事件，說明不了這一項為什麼是現在的樣子。';
    var form = K.formWord ? K.formWord(i) : '';
    var pc = S.style === 'percent' ? '<small class="pc">%</small>' : '';
    return '<article class="igu-vd" style="--c:' + d.c + ';--cl:' + colOf(i, light) + '">' +
      '<header class="igu-dh"><div class="igu-dh-gl"></div><div class="igu-dh-t"><p class="igu-dh-k">' + esc(g.zh || '') + '<span>' + esc(GEN[d.g] || '') + '</span></p><h2>' + esc(d.zh) + '</h2><p class="igu-dh-en">' + esc(cap(d.en)) + '</p></div>' +
      '<nav class="igu-dnav"><button class="igu-dn" data-g="vd-step" data-v="-1" aria-label="上一項"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7"/></svg></button><button class="igu-dn" data-g="vd-step" data-v="1" aria-label="下一項"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg></button></nav></header>' +
      '<div class="igu-dv"><b class="igu-big"><span class="od"></span>' + pc + '</b><dl class="igu-meta">' +
      '<div><dt>程度</dt><dd class="m-band">' + esc(K.WS.band(v)) + '</dd></div>' +
      '<div><dt>變化</dt><dd class="m-dir">' + dirIcon(K.disp ? 'flat' : dir) + esc(K.disp ? '回放中' : DIRZH[dir]) + '</dd></div>' +
      '<div><dt>更新</dt><dd class="tn m-at">' + esc(K.fmt(S.snap.at)) + '</dd></div></dl></div>' +
      '<p class="igu-sum">' + sum + '</p>' +
      '<section class="igu-sec igu-hs"><div class="igu-sech"><h3>變化曲線<small>History</small></h3><div class="igu-seg" role="tablist" aria-label="時間範圍" data-wk-capsule="igu-rng" data-wk-capsule-on="#igroot[data-hall=midnight] .on"><button role="tab" data-g="vd-rng" data-v="24" aria-selected="true" class="on">24 小時</button><button role="tab" data-g="vd-rng" data-v="7" aria-selected="false">7 天</button><i class="igu-segi" aria-hidden="true"></i></div></div>' +
      '<div class="igu-chart"><svg class="ig-chart igu-cv" id="igu-cv" role="img" aria-label="' + esc(d.zh) + '的變化曲線" tabindex="0"></svg></div>' +
      '<p class="igu-legend" id="igu-lg"><span class="lg-s"></span>實際紀錄<span class="lg-d"></span>沒有紀錄的時段（只是視覺上的連接）</p></section>' +
      '<section class="igu-sec igu-art"><h3>藝術形態<small>Art form</small></h3><p><span class="q">「' + esc(ART[i] || '') + '」</span>' + (form ? '在' + esc(K.HBY[S.hall].zh) + '裡表現為<b>' + esc(form) + '</b>。' : '') + esc(K.formMore ? K.formMore(i) : '') + '</p></section>' +
      '<section class="igu-sec"><h3>相關事件<small>Events</small></h3><ol class="igu-ev" id="igu-ev"><li class="muted">讀取中</li></ol></section>' +
      (src.length ? '<details class="igu-how"><summary>這個數字怎麼算的</summary><ul>' + src.map(function (s2) { return '<li>' + esc(s2) + '</li>'; }).join('') + '</ul></details>' : '') +
      '<p class="igu-notice"><i aria-hidden="true"></i>' + esc(K.WS.NOTICE) + '</p></article>';
  }
  function openVal(i, src) {
    var d = DEFS[i]; if (!d || !S.snap) return;
    var wasOpen = SH.open && SH.kind === 'val' && !SH.closing;
    var srcEl = src && src.isConnected && src.closest && src.closest('.igu-it,.igu-lb') ? src.closest('.igu-it,.igu-lb') : null;
    if (!srcEl) srcEl = (ST.items[i] && inView(ST.items[i].el) ? ST.items[i].el : null) || (LB.els[i] ? LB.els[i].el : null);
    S.sel = i; VD.i = i; SH.vi = i;
    paintVals(); reveal(i);
    var sh = openSheet(drawerHtml(i), d.zh, false, { kind: 'val', cls: 'igu-vds' + (lightDrawer() ? ' light' : '') });
    var light = lightDrawer(), hgl = sh.querySelector('.igu-dh-gl'), big = sh.querySelector('.igu-big .od');
    if (hgl && GL) { var g = GL.svg(i, (TW.cur[i] != null ? TW.cur[i] : (vals()[i] || 0) / 100), colOf(i, light), { dial: true }); g._col = colOf(i, light); hgl.appendChild(g); reg(i, g); }
    odo(big, bigStr(vals()[i] || 0), true);
    focusSheet();
    segInd(false);
    if (!wasOpen && srcEl && !reduce()) fly(srcEl, hgl, sh.querySelector('.igu-big'));
    else if (wasOpen && !reduce()) { var art = sh.querySelector('.igu-vd'); if (art && art.animate) art.animate([{ opacity: 0, transform: 'translateX(' + (VD.dir || 1) * 14 + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: EASE }); }
    loadHist(i);
  }
  // 共享元素：符號與數字從數值譜（或作品上的節點）飛到抽屜標題
  function fly(srcEl, hgl, hbig) {
    var sg = srcEl.querySelector('.ig-star svg') || null, sv0 = srcEl.querySelector('.vv .od') || srcEl.querySelector('em');
    if (!hgl) return;
    var lay = $('igsheet');
    // 目標：抽屜停好時的位置（現在抽屜還在下方，扣掉位移）
    var t = rectIn(hgl.querySelector('svg') || hgl); t.y -= SH.y - (SH.rest || 0);
    var from = sg ? rectIn(sg) : rectIn(srcEl);
    var clone = document.createElement('div'); clone.className = 'igu-fly'; clone.setAttribute('aria-hidden', 'true');
    clone.style.cssText = 'left:' + from.x + 'px;top:' + from.y + 'px;width:' + from.w + 'px;height:' + from.h + 'px';
    if (sg) clone.appendChild(sg.cloneNode(true)); else clone.innerHTML = '<i class="igu-fdot" style="background:' + colOf(VD.i) + '"></i>';
    lay.appendChild(clone);
    var hs = hgl.querySelector('svg'); if (hs) hs.style.opacity = '0';
    if (sg) sg.style.visibility = 'hidden';
    var sx = t.w / from.w, dur = 560;
    var a1 = clone.animate([{ transform: 'translate3d(0,0,0) scale(1)' }, { transform: 'translate3d(' + (t.x - from.x) + 'px,' + (t.y - from.y) + 'px,0) scale(' + sx + ')' }], { duration: dur, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'forwards' });
    a1.onfinish = function () { if (hs) hs.style.opacity = ''; if (sg) sg.style.visibility = ''; var a2 = clone.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 140, fill: 'forwards' }); a2.onfinish = function () { clone.remove(); }; };
    // 數字：從譜上的小數字放大到抽屜的大數字
    if (sv0 && hbig) {
      var f0 = rectIn(sv0), t2 = rectIn(hbig); t2.y -= SH.y - (SH.rest || 0);
      var nc = document.createElement('span'); nc.className = 'igu-flyv'; nc.textContent = ((sv0._sr && sv0._sr.textContent) || sv0.getAttribute('aria-label') || sv0.textContent || '').trim();
      var fs0 = parseFloat(getComputedStyle(sv0).fontSize) || 16, fs1 = parseFloat(getComputedStyle(hbig).fontSize) || 56;
      nc.style.cssText = 'left:' + f0.x + 'px;top:' + f0.y + 'px;font-size:' + fs0 + 'px;color:' + getComputedStyle(sv0).color;
      lay.appendChild(nc);
      hbig.style.opacity = '0';
      var k2 = fs1 / fs0, b1 = nc.animate([{ transform: 'translate3d(0,0,0) scale(1)', opacity: 1 }, { transform: 'translate3d(' + (t2.x - f0.x) + 'px,' + (t2.y - f0.y) + 'px,0) scale(' + k2 + ')', opacity: 1 }], { duration: dur, easing: 'cubic-bezier(.3,.9,.3,1)', fill: 'forwards' });
      b1.onfinish = function () { hbig.style.opacity = ''; nc.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 120, fill: 'forwards' }).onfinish = function () { nc.remove(); }; };
    }
  }
  function flyBack(i) {
    if (reduce() || !SH.el) return;
    var it = ST.items[i]; if (!it || !it.gl || !inView(it.el) || !full()) return;
    var hs = SH.el.querySelector('.igu-dh-gl svg'); if (!hs) return;
    var from = rectIn(hs), t = rectIn(it.gl), lay = root;
    var clone = document.createElement('div'); clone.className = 'igu-fly back'; clone.setAttribute('aria-hidden', 'true');
    clone.style.cssText = 'left:' + from.x + 'px;top:' + from.y + 'px;width:' + from.w + 'px;height:' + from.h + 'px';
    clone.appendChild(hs.cloneNode(true)); lay.appendChild(clone); hs.style.opacity = '0'; it.gl.style.visibility = 'hidden';
    var a = clone.animate([{ transform: 'none' }, { transform: 'translate3d(' + (t.x - from.x) + 'px,' + (t.y - from.y) + 'px,0) scale(' + (t.w / from.w) + ')' }], { duration: 440, easing: 'cubic-bezier(.4,.1,.2,1)', fill: 'forwards' });
    a.onfinish = function () { it.gl.style.visibility = ''; clone.remove(); };
    setTimeout(function () { if (clone.parentNode) { it.gl.style.visibility = ''; clone.remove(); } }, 900);
  }
  function segInd(anim) {
    var sh = SH.el; if (!sh) return;
    var seg = sh.querySelector('.igu-seg'), on = seg && seg.querySelector('.on'), ind = seg && seg.querySelector('.igu-segi'); if (!on || !ind) return;
    ind.style.transition = anim && !reduce() ? '' : 'none';
    ind.style.transform = 'translateX(' + (on.offsetLeft + 8) + 'px) scaleX(' + ((on.offsetWidth - 16) / 100) + ')';
  }
  function loadHist(i) {
    var now = Date.now();
    hist7().then(function (hs) {
      if (VD.i !== i || !SH.el) return;
      VD.hs = hs; drawRange(i, true);
      var d = DEFS[i], ev = [], last = null;
      hs.forEach(function (x) { if (last && Math.abs((x.v[i] || 0) - (last.v[i] || 0)) >= 4) ev.push({ at: x.at, d: (x.v[i] || 0) - (last.v[i] || 0), why: x.why }); last = x; });
      var sub = (K.WS.events ? K.WS.events(S.cid, now - 7 * 864e5, now) : []).filter(function (e2) { var def = K.WS.EVENTS && K.WS.EVENTS[e2.kind]; return def && def.d && def.d[d.key] != null; });
      sub.forEach(function (e2) { ev.push({ at: e2.at, d: K.WS.EVENTS[e2.kind].d[d.key], why: e2.text, evt: true }); });
      ev.sort(function (a, b) { return a.at - b.at; });
      var ul = $('igu-ev'); if (!ul) return;
      var src = (S.snap.sources && S.snap.sources[i]) || [];
      ul.innerHTML = ev.slice(-6).reverse().map(function (e, k) {
        var up = e.d > 0;
        return '<li style="--k:' + k + '"><time>' + esc(K.fmt(e.at)) + '</time><span>' + esc(e.why || '狀態更新') + (e.evt ? '<small>模擬事件</small>' : '') + '</span><em class="' + (up ? 'up' : 'dn') + '">' + dirIcon(up ? 'up' : 'down') + (e.evt ? (up ? '推高' : '拉低') : fmtDelta(e.d).replace(/^[＋－]/, '')) + '</em></li>';
      }).join('') || '<li class="muted">這七天沒有和這一項有關的事件</li>';
    });
  }
  function drawRange(i, first) {
    var svg = $('igu-cv'); if (!svg || !VD.hs) return;
    var now = Date.now(), d = DEFS[i], r = VD.range;
    var from = now - (r === 24 ? 864e5 : 7 * 864e5), hs = VD.hs.filter(function (x) { return x.at >= from; });
    chart(svg, hs, i, from, now, r === 24 ? 2 * 3600e3 : 12 * 3600e3, colOf(i, lightDrawer()), { h: 148, range: r, delay: first && !reduce() ? 260 : 0 });
    var lg = $('igu-lg'); if (lg) lg.classList.toggle('off', !(svg._cd && svg._cd.gaps && svg._cd.gaps.length));
  }

  // ================= 曲線 =================
  var CHN = 0;
  function mono(pts) {
    // 單調三次插值（Fritsch–Carlson）：平滑但不會超出資料的高低
    var n = pts.length; if (n < 2) return '';
    if (n === 2) return 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1) + 'L' + pts[1][0].toFixed(1) + ' ' + pts[1][1].toFixed(1);
    var dx = [], dy = [], m = [], t = [];
    for (var k = 0; k < n - 1; k++) { dx[k] = pts[k + 1][0] - pts[k][0]; dy[k] = pts[k + 1][1] - pts[k][1]; m[k] = dx[k] ? dy[k] / dx[k] : 0; }
    t[0] = m[0]; t[n - 1] = m[n - 2];
    for (k = 1; k < n - 1; k++) t[k] = m[k - 1] * m[k] <= 0 ? 0 : (m[k - 1] + m[k]) / 2;
    for (k = 0; k < n - 1; k++) { if (m[k] === 0) { t[k] = 0; t[k + 1] = 0; continue; } var a = t[k] / m[k], b = t[k + 1] / m[k], s = a * a + b * b; if (s > 9) { var tt = 3 / Math.sqrt(s); t[k] = tt * a * m[k]; t[k + 1] = tt * b * m[k]; } }
    var d = 'M' + pts[0][0].toFixed(1) + ' ' + pts[0][1].toFixed(1);
    for (k = 0; k < n - 1; k++) { var h = dx[k] / 3; d += 'C' + (pts[k][0] + h).toFixed(1) + ' ' + (pts[k][1] + t[k] * h).toFixed(1) + ' ' + (pts[k + 1][0] - h).toFixed(1) + ' ' + (pts[k + 1][1] - t[k + 1] * h).toFixed(1) + ' ' + pts[k + 1][0].toFixed(1) + ' ' + pts[k + 1][1].toFixed(1); }
    return d;
  }
  function tlab(t, span) { var d = new Date(t), p = function (n) { return (n < 10 ? '0' : '') + n; }; return span <= 1.5 * 864e5 ? p(d.getHours()) + ':' + p(d.getMinutes()) : (d.getMonth() + 1) + '/' + d.getDate(); }
  function chart(svg, hs, i, from, to, gap, color, o) {
    if (!svg) return;
    o = o || {};
    var id = 'igch' + (++CHN), W = svg.clientWidth || (svg.parentNode && svg.parentNode.clientWidth) || 330, H = o.h || svg.clientHeight || 132;
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H); svg.setAttribute('preserveAspectRatio', 'xMidYMid meet');
    svg.classList.add('igu-cv'); svg.style.height = H + 'px';
    var L = 30, R = 10, T = 12, B = 22, X = function (t) { return L + (t - from) / (to - from) * (W - L - R); }, Y = function (v) { return T + (1 - v / 100) * (H - T - B); };
    var rm = reduce(), delay = o.delay || 0, out = '';
    out += '<defs><linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="' + color + '" stop-opacity=".26"/><stop offset="1" stop-color="' + color + '" stop-opacity="0"/></linearGradient>' +
      '<pattern id="' + id + 'h" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="5" class="hatch"/></pattern></defs>';
    [0, 50, 100].forEach(function (v) { out += '<line class="grid" x1="' + L + '" x2="' + (W - R) + '" y1="' + Y(v) + '" y2="' + Y(v) + '"/><text class="ax" x="' + (L - 8) + '" y="' + (Y(v) + 3) + '" text-anchor="end">' + (S.style === 'percent' ? (v === 0 ? '0' : v === 50 ? '50' : '100') : (v === 0 ? '0' : v === 50 ? '0.5' : '1.0')) + '</text>'; });
    var span = to - from;
    [0, 0.5, 1].forEach(function (k) { var t = from + span * k; out += '<text class="ax" x="' + X(t) + '" y="' + (H - 6) + '" text-anchor="' + (k === 0 ? 'start' : k === 1 ? 'end' : 'middle') + '">' + (k === 1 ? '現在' : tlab(t, span)) + '</text>'; });
    var pts = hs.filter(function (x) { return x.at >= from - 1 && x.at <= to + 1; }).map(function (x) { return { x: X(x.at), y: Y(x.v[i] || 0), at: x.at, v: x.v[i] || 0 }; });
    svg._cd = { pts: pts, gaps: [], X: X, Y: Y, W: W, H: H, L: L, R: R, T: T, B: B, color: color, from: from, to: to };
    if (pts.length < 2) {
      if (pts.length === 1) {
        var p0 = pts[0];
        out += '<line class="g1" x1="' + Math.max(L, p0.x - 16) + '" x2="' + Math.min(W - R, p0.x + 16) + '" y1="' + p0.y + '" y2="' + p0.y + '" stroke="' + color + '"/><circle class="pt last" cx="' + p0.x + '" cy="' + p0.y + '" r="3" fill="' + color + '"/>';
        out += '<text class="msg" x="' + (L + (W - L - R) / 2) + '" y="' + (T + 16) + '" text-anchor="middle">這段時間只有一筆快照（' + K.fmt(p0.at) + '）</text>';
      } else out += '<text class="msg" x="' + (L + (W - L - R) / 2) + '" y="' + (H / 2) + '" text-anchor="middle">這段時間沒有存下的快照</text>';
      svg.innerHTML = out; scrub(svg); return;
    }
    var runs = [], run = [pts[0]], gaps = [];
    for (var k = 1; k < pts.length; k++) {
      if (pts[k].at - pts[k - 1].at > gap) { runs.push(run); gaps.push([pts[k - 1], pts[k]]); run = []; }
      run.push(pts[k]);
    }
    runs.push(run);
    svg._cd.gaps = gaps;
    gaps.forEach(function (g) { var w = Math.max(1, g[1].x - g[0].x); out += '<rect class="gapr" x="' + g[0].x + '" y="' + T + '" width="' + w + '" height="' + (H - T - B) + '" fill="url(#' + id + 'h)"/>' + (w > 46 ? '<text class="gapt" x="' + (g[0].x + w / 2) + '" y="' + (T + 11) + '" text-anchor="middle">無紀錄</text>' : '') + '<path class="gapl" d="M' + g[0].x.toFixed(1) + ' ' + g[0].y.toFixed(1) + 'L' + g[1].x.toFixed(1) + ' ' + g[1].y.toFixed(1) + '" stroke="' + color + '"/>'; });
    var base = Y(0);
    runs.forEach(function (r2, k2) {
      var dd = r2.length > 1 ? mono(r2.map(function (p) { return [p.x, p.y]; })) : '';
      if (dd) out += '<path class="area" data-r="' + k2 + '" d="' + dd + 'L' + r2[r2.length - 1].x.toFixed(1) + ' ' + base + 'L' + r2[0].x.toFixed(1) + ' ' + base + 'Z" fill="url(#' + id + 'g)"/><path class="ln" data-r="' + k2 + '" d="' + dd + '" stroke="' + color + '"/>';
    });
    var step = pts.length > 60 ? Math.ceil(pts.length / 60) : 1;
    pts.forEach(function (p, k3) { if (k3 % step && k3 !== pts.length - 1) return; out += '<circle class="pt' + (k3 === pts.length - 1 ? ' last' : '') + '" cx="' + p.x.toFixed(1) + '" cy="' + p.y.toFixed(1) + '" r="' + (k3 === pts.length - 1 ? 3 : 1.7) + '" fill="' + color + '" style="--t:' + ((p.x - L) / (W - L - R)).toFixed(3) + '"/>'; });
    out += '<circle class="halo" cx="' + pts[pts.length - 1].x.toFixed(1) + '" cy="' + pts[pts.length - 1].y.toFixed(1) + '" r="3" stroke="' + color + '"/>';
    svg.innerHTML = out;
    // 逐段描繪：每一段依它在時間軸上的位置接力畫出來；資料點跟著線依序出現
    var DUR = 1000;
    if (!rm && svg.animate) {
      [].forEach.call(svg.querySelectorAll('path.ln'), function (pth) {
        var len = pth.getTotalLength ? pth.getTotalLength() : 0, r2 = runs[+pth.getAttribute('data-r')], x0 = (r2[0].x - L) / (W - L - R), x1 = (r2[r2.length - 1].x - L) / (W - L - R);
        if (!len) return;
        pth.style.strokeDasharray = len + ' ' + len;
        pth.animate([{ strokeDashoffset: len }, { strokeDashoffset: 0 }], { duration: Math.max(240, DUR * (x1 - x0)), delay: delay + DUR * x0, easing: 'cubic-bezier(.45,.05,.3,1)', fill: 'both' });
      });
      [].forEach.call(svg.querySelectorAll('path.area'), function (a) { a.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: delay + DUR * 0.55, easing: 'ease-out', fill: 'both' }); });
      [].forEach.call(svg.querySelectorAll('.gapr,.gapl,.gapt'), function (a) { a.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, delay: delay + 200, fill: 'both' }); });
      [].forEach.call(svg.querySelectorAll('circle.pt'), function (c) { var t = +c.style.getPropertyValue('--t') || 0; c.animate([{ opacity: 0, transform: 'scale(.2)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 360, delay: delay + DUR * t + 60, easing: 'cubic-bezier(.3,1.5,.5,1)', fill: 'both' }); });
      var hl = svg.querySelector('.halo'); if (hl) hl.animate([{ opacity: 0, transform: 'scale(1)' }, { opacity: 0.9, transform: 'scale(1)', offset: 0.1 }, { opacity: 0, transform: 'scale(3.2)' }], { duration: 1300, delay: delay + DUR + 80, easing: 'ease-out', fill: 'both' });
    }
    scrub(svg);
  }
  // 拖曳讀值：細十字線＋浮動數值；在缺口裡會說「這段沒有紀錄」；鍵盤左右鍵也可以
  function scrub(svg) {
    if (svg._scrub) { svg._scrub.hide(); return; }
    var ui = null, idx = -1, hideT = null;
    function mk() {
      var cd = svg._cd; if (!cd) return null;
      if (ui && ui.g.isConnected) return ui;
      var g = sv('g', { class: 'xh' }, svg), vl = sv('line', { class: 'xv' }, g), hl = sv('line', { class: 'xhz' }, g), dot = sv('circle', { class: 'xd', r: '3.6' }, g), tip = sv('g', { class: 'tip' }, g), bg = sv('rect', { rx: '3', ry: '3' }, tip), t1 = sv('text', { class: 't1' }, tip), t2 = sv('text', { class: 't2' }, tip);
      ui = { g: g, vl: vl, hl: hl, dot: dot, tip: tip, bg: bg, t1: t1, t2: t2 };
      return ui;
    }
    function at(px) {
      var cd = svg._cd; if (!cd || !cd.pts.length) return;
      var u = mk(); if (!u) return;
      var gapHit = null; cd.gaps.forEach(function (g2) { if (px > g2[0].x + 3 && px < g2[1].x - 3) gapHit = g2; });
      var best = 0; cd.pts.forEach(function (p, k) { if (Math.abs(p.x - px) < Math.abs(cd.pts[best].x - px)) best = k; });
      idx = best; var p = cd.pts[best], x = gapHit ? cl(px, cd.L, cd.W - cd.R) : p.x;
      u.g.style.opacity = '1'; clearTimeout(hideT);
      u.vl.setAttribute('x1', x); u.vl.setAttribute('x2', x); u.vl.setAttribute('y1', cd.T); u.vl.setAttribute('y2', cd.H - cd.B);
      u.hl.setAttribute('x1', cd.L); u.hl.setAttribute('x2', cd.W - cd.R); u.hl.setAttribute('y1', p.y); u.hl.setAttribute('y2', p.y);
      u.hl.style.opacity = gapHit ? '0' : ''; u.dot.style.opacity = gapHit ? '0' : '';
      u.dot.setAttribute('cx', p.x); u.dot.setAttribute('cy', p.y); u.dot.setAttribute('stroke', cd.color);
      u.t1.textContent = gapHit ? '沒有紀錄' : (S.style === 'percent' ? Math.round(p.v) + '%' : (p.v / 100).toFixed(2));
      u.t2.textContent = gapHit ? K.fmt(gapHit[0].at) + ' – ' + K.fmt(gapHit[1].at) : K.fmt(p.at);
      var w = Math.max(u.t1.getComputedTextLength ? u.t1.getComputedTextLength() : 30, u.t2.getComputedTextLength ? u.t2.getComputedTextLength() : 60) + 16;
      var tx = cl(x - w / 2, 2, cd.W - w - 2), ty = gapHit ? cd.T + 14 : (p.y - 46 < 2 ? p.y + 12 : p.y - 46);
      u.bg.setAttribute('x', tx); u.bg.setAttribute('y', ty); u.bg.setAttribute('width', w); u.bg.setAttribute('height', 36);
      u.t1.setAttribute('x', tx + 8); u.t1.setAttribute('y', ty + 15); u.t2.setAttribute('x', tx + 8); u.t2.setAttribute('y', ty + 29);
      svg.setAttribute('aria-label', (gapHit ? '沒有紀錄的時段 ' : '') + u.t2.textContent + ' ' + u.t1.textContent);
    }
    function hide(now) { clearTimeout(hideT); if (!ui) return; if (now) { ui.g.style.opacity = '0'; return; } hideT = setTimeout(function () { if (ui) ui.g.style.opacity = '0'; }, 1600); }
    var down = false;
    function px(e) { var r = svg.getBoundingClientRect(), cd = svg._cd; return (e.clientX - r.left) / r.width * (cd ? cd.W : r.width); }
    svg.addEventListener('pointerdown', function (e) { down = true; try { svg.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ } at(px(e)); e.stopPropagation(); });
    svg.addEventListener('pointermove', function (e) { if (down || e.pointerType === 'mouse') at(px(e)); });
    svg.addEventListener('pointerup', function () { down = false; hide(); });
    svg.addEventListener('pointercancel', function () { down = false; hide(); });
    svg.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
    svg.addEventListener('keydown', function (e) {
      var cd = svg._cd; if (!cd || !cd.pts.length) return;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { idx = cl((idx < 0 ? cd.pts.length - 1 : idx) + (e.key === 'ArrowLeft' ? -1 : 1), 0, cd.pts.length - 1); at(cd.pts[idx].x); e.preventDefault(); e.stopPropagation(); }
    });
    svg.addEventListener('blur', function () { hide(); });
    svg._scrub = { hide: function () { hide(true); ui = null; } };
  }

  // ================= 掛上 gallery.js =================
  function hooks(H) {
    H['vd-rng'] = function (b, v) {
      VD.range = +v; var seg = b.parentNode;
      [].forEach.call(seg.querySelectorAll('button'), function (x) { var on = x === b; x.classList.toggle('on', on); x.setAttribute('aria-selected', on); });
      segInd(true); drawRange(VD.i, false);
    };
    H['vd-step'] = function (b, v) {
      var n = DEFS.length, i = ((VD.i + (+v)) % n + n) % n; VD.dir = +v;
      openVal(i);
    };
  }
  function attach(k) {
    K = k; root = k.root; S = k.S; DEFS = k.DEFS; GROUPS = k.GROUPS;
    root.classList.add('igui');
    hooks(k.hook);
    // 狀態引擎的 history 用游標一筆一筆讀，資料多時在忙碌的頁面上要好幾秒（時間軸、回放、日曆都卡在讀取中）。
    // 這裡換成 getAll 一次讀完，任何問題都退回原本的實作。
    if (K.WS && K.WS.history && !K.WS.history._fast) {
      ORIGH = K.WS.history;
      var fh = function (cid, from, to) { from = from || 0; to = to || Date.now() + 1; return fastHistory(cid, from, to); };
      fh._fast = 1; K.WS.history = fh;
    }
    // 外觀設定換了版面（美化工坊）就重建譜
    if (window.MutationObserver) new MutationObserver(function () { if (S.snap) { ST.sig = ''; paintVals(); } }).observe(root, { attributes: true, attributeFilter: ['data-atl-lay'] });
    // 白天／展館切換：顏色改了，抽屜的配色跟著換
    window.addEventListener('resize', function () { if (full() && ST.groups.length) indAt(progress(), false); });
  }

  window.IGUI = {
    attach: attach, cats: paintCats, vals: paintVals, tools: paintTools, subPost: subPost, flashTool: flashTool,
    labels: drawLabels, labelsMode: labelsMode, refreshLabels: refreshLabels, reveal: reveal,
    openSheet: openSheet, closeSheet: closeSheet, sheetOpen: function () { return SH.open && !SH.closing; },
    openVal: openVal, chart: chart, odo: odo,
    display: function (vv) { K.disp = vv || null; paintVals(); refreshLabels(); refreshDrawer(); }
  };
})();
