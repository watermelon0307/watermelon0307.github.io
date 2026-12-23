/* WEATHER BOTTLE｜天氣瓶 — 主畫面小組件（os/weather-bottle/home-widget.js；由 os/Home.dc.html 載入）
   主畫面那邊只有三樣東西：小組件登記表多一行「bottle」、版面多一個空的 <div class="wbt" data-wb>、和載入這支檔案的一行。
   其餘都在這裡：
   · 看到 .wbt 出現就把瓶子放進去（wb.js 需要時才載；看不到主畫面時瓶子自己會停）
   · 小（168×164）：瓶子＋一行字；中（350×164）：瓶子＋城市、溫度、天氣、一句提醒、更新時間
   · 從小組件庫加「天氣瓶」時，如果它能剛好放在「天氣」的右邊、而且不會擠動任何現有的小組件，就放那裡；不行就照主畫面平常的規則找空位
   · 天氣瓶 App 裡按「放到主畫面」會留一個記號（warmth.bottle.addhome），這裡看到就幫忙放上去
   不搬動、不刪除使用者原本的任何小組件。 */
(function () {
  'use strict';
  var W = window.WOS, here = document.currentScript && document.currentScript.src ? document.currentScript.src : '', BASE = here.replace(/[^/]*$/, '');
  var live = [], scanT = 0, wbp = null, ADD_KEY = 'warmth.bottle.addhome';
  function css() {
    if (document.getElementById('wbt-css')) return;
    var s = document.createElement('style'); s.id = 'wbt-css';
    s.textContent = [
      '.wbt{position:absolute;inset:0;border-radius:inherit;overflow:hidden;pointer-events:none;display:flex;align-items:stretch;color:var(--wi,#27313D);font-family:var(--wk-sans,-apple-system,"PingFang TC","Noto Sans TC",sans-serif)}',
      '.wbt-b{position:relative;flex:none}',
      '.wbt-t{min-width:0;display:flex;flex-direction:column}',
      '.wbt-t>*{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}',
      /* 小：瓶子在上，一行字在下 */
      '.wbt[data-wb-size="s"]{flex-direction:column;padding:8px 10px 11px}',
      '.wbt[data-wb-size="s"] .wbt-b{flex:1;min-height:0}',
      '.wbt[data-wb-size="s"] .wbt-t{flex:none;flex-direction:row;justify-content:center;align-items:baseline;gap:6px;margin-top:2px}',
      '.wbt[data-wb-size="s"] .wbt-n{font:400 17px/1.1 var(--wk-serif,serif);letter-spacing:-.01em;font-variant-numeric:tabular-nums;flex:none}',
      '.wbt[data-wb-size="s"] .wbt-s{font:500 12.5px/1.2 var(--wk-sans,sans-serif);flex:0 1 auto}',
      '.wbt[data-wb-size="s"] .wbt-c{font:400 11.5px/1.2 var(--wk-sans,sans-serif);color:var(--ws,#5D6B7B);flex:0 1 auto}',
      '.wbt[data-wb-size="s"] :is(.wbt-tip,.wbt-u,.wbt-k){display:none}',
      /* 中：瓶子在左，字在右 */
      '.wbt[data-wb-size="m"]{padding:8px 16px 8px 10px;gap:8px}',
      '.wbt[data-wb-size="m"] .wbt-b{width:132px}',
      '.wbt[data-wb-size="m"] .wbt-t{flex:1;justify-content:center;gap:2px}',
      '.wbt[data-wb-size="m"] .wbt-k{font:500 9.5px/1.2 var(--wk-serif,serif);letter-spacing:.26em;color:var(--ws,#5D6B7B);opacity:.85}',
      '.wbt[data-wb-size="m"] .wbt-c{font:500 12.5px/1.3 var(--wk-sans,sans-serif);color:var(--ws,#5D6B7B);margin-top:3px}',
      '.wbt[data-wb-size="m"] .wbt-r{display:flex;align-items:baseline;gap:9px;overflow:visible}',
      '.wbt[data-wb-size="m"] .wbt-n{font:300 40px/1.05 var(--wk-serif,serif);letter-spacing:-.02em;font-variant-numeric:tabular-nums;flex:none}',
      '.wbt[data-wb-size="m"] .wbt-s{font:600 15px/1.3 var(--wk-serif,serif);letter-spacing:.04em;min-width:0;overflow:hidden;text-overflow:ellipsis}',
      '.wbt[data-wb-size="m"] .wbt-tip{font:400 12.5px/1.4 var(--wk-sans,sans-serif)}',
      '.wbt[data-wb-size="m"] .wbt-u{font:400 11px/1.3 var(--wk-sans,sans-serif);color:var(--ws,#5D6B7B)}',
      '.wbt[data-wb-size="s"] .wbt-r{display:contents}',
      '.wbt :is(.wbt-n,.wbt-s,.wbt-c,.wbt-tip,.wbt-u):empty{display:none}'
    ].join('\n');
    document.head.appendChild(s);
  }
  function loadWB() {
    if (window.WeatherBottle) return Promise.resolve(window.WeatherBottle);
    if (wbp) return wbp;
    wbp = new Promise(function (res, rej) { var s = document.createElement('script'); s.src = BASE + 'wb.js'; s.onload = function () { res(window.WeatherBottle); }; s.onerror = rej; document.head.appendChild(s); });
    return wbp;
  }
  function setText(el, s) { if (el.__t !== s) { el.__t = s; el.textContent = s; } }
  function fill(rec, i) {
    var neon = i.source === 'neon', empty = i.status === 'empty', noCity = !neon && !i.city, T = rec.t;
    setText(T.c, noCity ? '' : i.cityName + (neon ? '（虛構）' : ''));
    setText(T.n, empty || i.temp == null ? '' : i.temp + '°');
    setText(T.s, noCity ? '選一座城市' : empty ? '沒有資料' : (i.status === 'offline' && rec.size === 's' ? '離線 · ' : '') + i.stateName);
    setText(T.tip, noCity ? '點開天氣瓶，選你的城市' : empty ? '' : neon ? '跟著新霓市的遊戲進度' : i.tip);
    setText(T.u, noCity ? '' : i.statusText);
  }
  function mount(el) {
    if (el.__wb) return;
    el.__wb = true; css();
    var size = el.getAttribute('data-wb-size') === 'm' ? 'm' : 's';
    // 只「加上」瓶子的節點，不清掉 el 原有的子節點：el 是主畫面（React）管理的元素，清掉它的子節點會讓主畫面重畫時出錯（removeChild）
    var tpl = document.createElement('template'); tpl.innerHTML = '<div class="wbt-b"></div><div class="wbt-t"><span class="wbt-k" data-no-hans>WEATHER BOTTLE</span><span class="wbt-c"></span><span class="wbt-r"><b class="wbt-n" data-no-hans></b><span class="wbt-s"></span></span><span class="wbt-tip"></span><span class="wbt-u"></span></div>'; el.appendChild(tpl.content);
    var q = function (c) { return el.querySelector(c); }, rec = { el: el, size: size, h: null, dead: false, t: { c: q('.wbt-c'), n: q('.wbt-n'), s: q('.wbt-s'), tip: q('.wbt-tip'), u: q('.wbt-u') } };
    live.push(rec);
    loadWB().then(function (WB) { return WB.mount(q('.wbt-b'), { interactive: false, homeTile: true, maxTier: 'eco', onView: function (i) { fill(rec, i); } }); }).then(function (h) {
      if (rec.dead) { h.destroy(); return; }
      rec.h = h; fill(rec, h.info());
    }, function () { /* 載不到瓶子的程式：留空，不影響主畫面 */ });
  }
  function scan() {
    scanT = 0;
    var els = document.querySelectorAll('.wbt[data-wb]'), i;
    for (i = 0; i < els.length; i++) {
      var el = els[i], size = el.getAttribute('data-wb-size') === 'm' ? 'm' : 's', rec = null, k;
      if (el.closest('x-dc')) continue;   // 頁面樣板的原稿（還沒畫出來）：不能動，不然慢的裝置上整頁要重新編譯、重畫一次
      for (k = 0; k < live.length; k++) if (live[k].el === el) rec = live[k];
      if (!rec) mount(el); else if (rec.size !== size) rec.size = size;     // 換尺寸：版面靠 CSS，瓶子會自己跟著容器重畫
    }
    // 小組件被移除了 → 把瓶子收掉
    live = live.filter(function (r) { if (r.el.isConnected) return true; r.dead = true; if (r.h) r.h.destroy(); return false; });
  }
  function later() { if (!scanT) scanT = setTimeout(scan, 80); }
  try { new MutationObserver(later).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['data-wb-size'] }); } catch (e) { /* 略過 */ }
  later();

  if (!W || typeof W.adapt !== 'function') return;
  W.adapt('Home', function (inst) {
    if (!inst || inst.__wbt || typeof inst.wAdd !== 'function') return;
    inst.__wbt = true;
    /* 放在「天氣」右邊——只有在不會動到任何現有小組件時 */
    function beside(sz) {
      var s = inst.state; if (!s || !Array.isArray(s.wl) || sz !== 's') return false;
      var wxw = null, i; for (i = 0; i < s.wl.length; i++) if (s.wl[i].k === 'wx' && s.wl[i].sz === 's') { wxw = s.wl[i]; break; }
      if (!wxw) return false;
      try {
        var on = inst.wOn(wxw.p, s.wl), at = on.indexOf(wxw), id = 'w' + s.wseq, cand = on.slice(0, at + 1).concat([{ id: id, sz: 's' }], on.slice(at + 1));
        var before = inst.wPack(on).pos, after = inst.wPack(cand), same = on.every(function (w) { return before[w.id].c === after.pos[w.id].c && before[w.id].r === after.pos[w.id].r; });
        if (!same || after.rows > inst.wMax(wxw.p) || after.pos[id].r !== before[wxw.id].r || after.pos[id].c !== before[wxw.id].c + 1) return false;
        var k = s.wl.indexOf(wxw), wl = s.wl.slice(0, k + 1).concat([inst.wMk('bottle', 's', wxw.p, id)], s.wl.slice(k + 1));
        inst.wCommit(wl, { wseq: s.wseq + 1, page: wxw.p, libOn: false }, '已把「天氣瓶」放在天氣旁邊');
        return true;
      } catch (e) { return false; }
    }
    var add0 = inst.wAdd;
    inst.wAdd = function (k, sz) { if (k === 'bottle' && beside(sz)) return; return add0.call(inst, k, sz); };
    /* 天氣瓶 App 的「放到主畫面」 */
    function consume() {
      var v = null; try { v = window.localStorage.getItem(ADD_KEY); } catch (e) { v = null; }
      if (!v) return;
      try { window.localStorage.removeItem(ADD_KEY); } catch (e) { /* 略過 */ }
      var s = inst.state; if (!s || !Array.isArray(s.wl) || s.wl.some(function (w) { return w.k === 'bottle'; })) return;
      inst.wAdd('bottle', 's');
    }
    /* 已經有自己主畫面的人：天氣瓶上線時幫忙放一次到桌面（天氣旁邊放得下就放那裡，不然找空位；不搬動任何原本的小組件）。
       只放這一次：之後自己移除了就不會再跑回來 */
    var ONCE_KEY = 'warmth.bottle.home1';
    function once() {
      var done = null; try { done = window.localStorage.getItem(ONCE_KEY); } catch (e) { done = '1'; }
      if (done) return;
      var s = inst.state; if (!s || !Array.isArray(s.wl)) return;
      try { window.localStorage.setItem(ONCE_KEY, '1'); } catch (e) { return; }
      if (s.wl.some(function (w) { return w.k === 'bottle'; })) return;
      var pg = s.page; inst.wAdd('bottle', 's');
      // 放到別頁的話不要把人帶走，留在原本那一頁（提示會說放在第幾頁）
      if (inst.state && inst.state.page !== pg) try { inst.setState({ page: pg }); } catch (e) { /* 略過 */ }
    }
    setTimeout(once, 900);
    window.addEventListener('storage', function (e) { if (e.key === ADD_KEY && e.newValue) setTimeout(consume, 50); });
    window.addEventListener('wos:uncover', function () { setTimeout(consume, 300); });
    window.addEventListener('wos:unpark', function () { setTimeout(consume, 300); });
    setTimeout(consume, 600);
  });
})();
