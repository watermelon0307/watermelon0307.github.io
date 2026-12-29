/* 泡泡逐字出現（私聊 adapters.js、群聊 group.js 共用）。
 * 整句已經收到、也存好了，這裡只是把它一個字一個字擺出來；不碰模型的原始串流。
 * YWReveal.run(text, paint, done) → finish()：paint(目前露出的文字) 每一拍叫一次；finish() 立刻補齊。
 * YWReveal.ok(text)：這一則適不適合（減少動態、省電、背景分頁、太短、帶特殊標記的整句顯示）。
 */
(function () {
  'use strict';
  if (window.YWReveal) return;
  var TICK = 40, MAXMS = 1500, PER = 34;
  var live = new Set();
  function calm() {
    if (window.WarmthMotion?.still()) return true;
    try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* 略過 */ }
    try { if (localStorage.getItem('warmth.lowpower') === '1') return true; } catch (e) { /* 略過 */ }
    return document.documentElement.classList.contains('a11y-reduce');
  }
  // 一個字一格：表情、合字不從中間切開
  function chars(t) {
    try { if (window.Intl && Intl.Segmenter) return Array.from(new Intl.Segmenter('zh', { granularity: 'grapheme' }).segment(t), function (x) { return x.segment; }); } catch (e) { /* 略過 */ }
    return Array.from(t);
  }
  function ok(t) {
    t = String(t == null ? '' : t);
    return !document.hidden && t.length > 2 && t.length <= 2000 && !/\[\[|[〔♪]|https?:\/\//.test(t) && !calm();
  }
  function run(text, paint, done) {
    var list = chars(text), n = list.length, total = window.WarmthMotion?.ms(Math.min(MAXMS,n*PER)) ?? Math.min(MAXMS, n * PER), t0 = performance.now(), at = 0, timer = 0, over = false;
    function finish() {
      if (over) return;
      over = true; clearTimeout(timer); live.delete(finish);
      try { done(); } catch (e) { console.warn('[reveal]', e); }
    }
    function step() {
      if (over) return;
      // 照經過的時間算露出幾個字：主執行緒忙的時候直接跳過去，不補跑每一格
      var k = Math.min(n, Math.max(at + 1, Math.ceil((performance.now() - t0 + TICK) / total * n)));
      if (k >= n) { finish(); return; }
      at = k; paint(list.slice(0, k).join(''));
      timer = setTimeout(step, TICK);
    }
    live.add(finish); step();
    return finish;
  }
  function all() { Array.from(live).forEach(function (f) { f(); }); }
  document.addEventListener('visibilitychange', function () { if (document.hidden) all(); });
  document.addEventListener('wos:hidden', all);
  window.addEventListener('wos:motion',()=>{if(calm())all();});
  window.addEventListener('pagehide', all);
  window.YWReveal = { ok: ok, run: run, finishAll: all };
})();
