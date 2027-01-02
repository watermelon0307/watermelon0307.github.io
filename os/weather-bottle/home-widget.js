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
  var live = new Map(), retired = false, ADD_KEY = 'warmth.bottle.addhome';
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
  // Home and its small weather tile often ask for the same script in one
  // frame. Share only these public modules, never city or profile state.
  var parts = new Map();
  function part(name) {
    var key = name === 'wb-core.js' ? 'WBCore' : name === 'wb-shapes.js' ? 'WBShapes' :
      name === 'wb.js' ? 'WeatherBottle' : null;
    if (!key) return Promise.reject(new Error('Unknown weather module'));
    if (window[key]) return Promise.resolve(window[key]);
    if (parts.has(name)) return parts.get(name);
    var task = new Promise(function (resolve, reject) {
      var script = document.createElement('script');
      script.src = BASE + name;
      script.onload = function () {
        if (window[key]) resolve(window[key]);
        else script.onerror();
      };
      script.onerror = function () {
        script.remove();
        reject(new Error(name));
      };
      document.head.appendChild(script);
    }).finally(function () { parts.delete(name); });
    parts.set(name, task);
    return task;
  }
  if (W) W.weatherPart = part;
  function setText(el, s) { if (el.__t !== s) { el.__t = s; el.textContent = s; } }
  function fill(rec, i) {
    var neon = i.source === 'neon', empty = i.status === 'empty', noCity = !neon && !i.city, T = rec.t;
    setText(T.c, noCity ? '' : i.cityName + (neon ? '（虛構）' : ''));
    setText(T.n, empty || i.temp == null ? '' : i.temp + '°');
    setText(T.s, noCity ? '選一座城市' : empty ? '沒有資料' : (i.status === 'offline' && rec.size === 's' ? '離線 · ' : '') + i.stateName);
    setText(T.tip, noCity ? '點開天氣瓶，選你的城市' : empty ? '' : neon ? '跟著新霓市的遊戲進度' : i.tip);
    setText(T.u, noCity ? '' : i.statusText);
  }
  function label(key) { return W?.instance?.()?.homeText?.(key) || key; }
  function valid(rec) {
    return !retired && !rec.dead && rec.el.isConnected && W?.isCurrentProfile?.() !== false;
  }
  function start(rec) {
    if (!valid(rec) || rec.busy || rec.h) return;
    rec.busy = true;
    rec.failed = false;
    setText(rec.t.s, label('天氣瓶載入中…'));
    part('wb.js').then(async function (api) {
      if (!valid(rec)) return;
      // The tile can be removed while geometry or the engine is loading.
      await api.ready();
      if (!valid(rec)) return;
      var handle = await api.mount(rec.host, {
        interactive: false, homeTile: true, maxTier: 'eco',
        onView: function (info) { if (valid(rec)) fill(rec, info); }
      });
      if (!valid(rec)) { handle.destroy(); return; }
      rec.h = handle;
      fill(rec, handle.info());
    }).catch(function () {
      if (!valid(rec)) return;
      rec.failed = true;
      setText(rec.t.s, label('載入失敗'));
      setText(rec.t.tip, label('連線恢復或回桌面時重試'));
    }).finally(function () { rec.busy = false; });
  }
  function hidden() {
    return document.hidden || document.documentElement.matches('.wos-parked,.wos-covered,[data-wos-home-library]');
  }
  var wasHidden = hidden();
  function retry(event) {
    // Ignore the initial pageshow and duplicate shown/uncovered events. A
    // new attempt needs a real foreground transition or restored connection.
    var resume = wasHidden || event.type === 'online' || event.persisted;
    wasHidden = hidden();
    if (retired || !resume || wasHidden || navigator.onLine === false) return;
    for (var rec of live.values()) if (rec.failed) start(rec);
  }
  function dispose(el) {
    var rec = live.get(el);
    if (!rec) return;
    rec.dead = true;
    live.delete(el);
    if (rec.h) rec.h.destroy();
    // Remove only nodes owned by this adapter, never React's host element.
    rec.host.remove();
    rec.text.remove();
  }
  function sync(el) {
    if (retired || !el.isConnected || !el.hasAttribute('data-wb') || el.closest('x-dc')) return;
    var size = el.getAttribute('data-wb-size') === 'm' ? 'm' : 's';
    var rec = live.get(el);
    if (rec) { rec.size = size; return; }
    css();
    var tpl = document.createElement('template');
    tpl.innerHTML = '<div class="wbt-b"></div><div class="wbt-t"><span class="wbt-k" data-no-hans>WEATHER BOTTLE</span><span class="wbt-c"></span><span class="wbt-r"><b class="wbt-n" data-no-hans></b><span class="wbt-s"></span></span><span class="wbt-tip"></span><span class="wbt-u"></span></div>';
    var host = tpl.content.firstElementChild, text = tpl.content.lastElementChild;
    var field = function (c) { return text.querySelector('.wbt-' + c); };
    rec = { el: el, size: size, host: host, text: text,
      t: { c: field('c'), n: field('n'), s: field('s'), tip: field('tip'), u: field('u') } };
    live.set(el, rec);
    el.appendChild(tpl.content);
    start(rec);
  }
  // No document observer on current Home. DOM moves during a drag fire a
  // disconnect/connect pair in one task. Keep the renderer alive for a move.
  var observer, scanT;
  if (document.currentScript?.hasAttribute('data-weather-tiles') && window.customElements) {
    customElements.define('warmth-weather-tile', class extends HTMLElement {
      // Keep the ordinary div as the host so older cached adapters still
      // see the same .wbt element (React 18 emits className on custom tags).
      static get observedAttributes() { return ['data-wb-size']; }
      connectedCallback() {
        this.tile = this.parentElement;
        if (this.tile?.matches('.wbt')) sync(this.tile);
      }
      attributeChangedCallback() {
        if (this.isConnected) Promise.resolve().then(() => { if (this.tile) sync(this.tile); });
      }
      disconnectedCallback() {
        var tile = this.tile;
        this.tile = null;
        Promise.resolve().then(() => { if (tile && this.tile !== tile) dispose(tile); });
      }
    });
  } else {
    // Older cached documents use a div without custom-element callbacks.
    var scan = function () {
      scanT = 0;
      document.querySelectorAll('.wbt[data-wb]').forEach(sync);
      for (var el of live.keys()) if (!el.isConnected) dispose(el);
    };
    var later = function () { if (!scanT) scanT = setTimeout(scan, 80); };
    observer = new MutationObserver(later);
    observer.observe(document.documentElement, { childList: true, subtree: true,
      attributes: true, attributeFilter: ['data-wb-size'] });
    later();
  }
  window.addEventListener('online', retry);
  window.addEventListener('pageshow', retry);
  document.addEventListener('visibilitychange', retry);
  document.addEventListener('wos:covered', retry);
  document.addEventListener('wos:hidden', retry);
  document.addEventListener('wos:uncovered', retry);
  document.addEventListener('wos:shown', retry);
  document.addEventListener('wos:home-library', retry);
  window.addEventListener('wos:discard', function () {
    retired = true;
    observer?.disconnect();
    clearTimeout(scanT);
    for (var el of live.keys()) dispose(el);
  });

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
      } catch (e) { return false; }
      // Once an insertion was attempted, never fall through to a second
      // add. A failed commit leaves an editable, unsaved tile in memory.
      return {saved:inst.wCommit(wl, { wseq: s.wseq + 1, page: wxw.p, libOn: false }, '已把「天氣瓶」放在天氣旁邊')};
    }
    var add0 = inst.wAdd;
    inst.wAdd = function (k, sz) {
      var side = k === 'bottle' && arguments.length < 3 && beside(sz);
      return side ? side.saved : add0.apply(inst, arguments);
    };
    /* 天氣瓶 App 的「放到主畫面」 */
    var pinTimer;
    function consume() {
      pinTimer = 0;
      if (retired || hidden() || inst.deskCurrent?.()===false || inst._deskProblem) return;
      var v = null; try { v = window.localStorage.getItem(ADD_KEY); } catch (e) { v = null; }
      if (!v || !Array.isArray(inst.state?.wl)) return;
      var placed = () => inst.state.wl.some(w => w.k === 'bottle' && w.id !== 'w3');
      if (!placed() && inst.wAdd('bottle', 's') === false) return;
      // Legacy Home versions returned undefined even on success. Check
      // the live result and the snapshot that the launcher actually saved.
      if (retired || inst._deskProblem || inst.deskCurrent?.()===false || !placed()) return;
      try {
        var file = window.localStorage.getItem('warmth.home.widgets');
        if (inst._deskBase && file !== inst._deskBase.widgets) return;
        if (!JSON.parse(file)?.list?.some(w => w?.k === 'bottle' && w.id !== 'w3')) return;
        if (window.localStorage.getItem(ADD_KEY) === v) window.localStorage.removeItem(ADD_KEY);
      } catch (e) { /* Keep the request for the next active desktop. */ }
    }
    // 只有「放到主畫面」或使用者挑選的小組件會新增天氣瓶。
    // The originating screen may still cover Home. A single check on
    // return also consumes an offline request and surfaces layout errors.
    function schedule(ms) {
      clearTimeout(pinTimer);
      pinTimer = retired || hidden() ? 0 : setTimeout(consume,ms);
    }
    function changed(e) { if (e.key === ADD_KEY && e.newValue) schedule(50); }
    function resume() { schedule(250); }
    var events = ['wos:uncovered','wos:shown','wos:home-library','visibilitychange'];
    window.addEventListener('storage', changed);
    window.addEventListener('pageshow', resume);
    events.forEach(name => document.addEventListener(name, resume));
    window.addEventListener('wos:discard', function () {
      clearTimeout(pinTimer);
      window.removeEventListener('storage', changed);
      window.removeEventListener('pageshow', resume);
      events.forEach(name => document.removeEventListener(name, resume));
    }, {once:true});
    schedule(600);
  });
})();
