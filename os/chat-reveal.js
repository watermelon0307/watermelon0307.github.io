/* 泡泡逐字出現（私聊 adapters.js、群聊 group.js 共用）。
 * 整句已經收到、也存好了，這裡只是把它一個字一個字擺出來；不碰模型的原始串流。
 * YWReveal.run(text, paint, done) → finish()：paint(目前露出的文字) 每一拍叫一次；finish() 立刻補齊。
 * YWReveal.ok(text)：這一則適不適合（減少動態、省電、背景分頁、太短、帶特殊標記的整句顯示）。
 */
(function () {
  'use strict';
  if (window.YWReveal) return;
  var MAXMS = 1500, PER = 34, visible = true, segmenter;
  var live = new Set();
  function calm() {
    if (window.WarmthMotion?.still()) return true;
    try { if (matchMedia('(prefers-reduced-motion: reduce)').matches) return true; } catch (e) { /* 略過 */ }
    try { if (localStorage.getItem('warmth.lowpower') === '1') return true; } catch (e) { /* 略過 */ }
    return document.documentElement.classList.contains('a11y-reduce');
  }
  // 常見中日韓文字與 ASCII 可以直接切片。其餘文字只記斷點，避免每一幀
  // 重建整個字元陣列。缺乏分字能力時完整顯示，保留組合字與表情。
  function offsets(text) {
    if (!/[^\t\n\u0020-\u007e\u3000-\u3029\u3041-\u3096\u30a0-\u30ff\u3400-\u9fff\uac00-\ud7a3\uff01-\uff60]/.test(text)) return null;
    try {
      if (!segmenter) segmenter = new Intl.Segmenter('zh', { granularity: 'grapheme' });
      var cuts = [];
      for (var item of segmenter.segment(text)) cuts.push(item.index);
      return cuts;
    } catch (_) { return []; }
  }
  function ok(t) {
    t = String(t == null ? '' : t);
    return visible && !document.hidden && t.length > 2 && t.length <= 2000 && !/\[\[|[〔♪]|https?:\/\//.test(t) && !calm();
  }
  function run(text, paint, done) {
    var cuts = offsets(text), n = cuts ? cuts.length : text.length;
    var base = Math.min(MAXMS, n * PER), total = window.WarmthMotion?.ms(base) ?? base;
    var start = performance.now(), at = 0, slot = -1, frame = 0, timer = 0, over = false;
    function finish() {
      if (over) return;
      over = true;
      live.delete(finish);
      clearTimeout(timer);
      if (frame) cancelAnimationFrame(frame);
      try { done(); } catch (e) { console.warn('[reveal]', e); }
    }
    function step(now) {
      frame = 0;
      if (over) return;
      if (!visible || document.hidden || window.WarmthMotion?.still()) return finish();
      // Advance by elapsed time, never replay missed callbacks. Keep the
      // original immediate first batch and bound text layout on 120 Hz panels.
      var elapsed = Math.max(0, now - start);
      var k = Math.ceil((elapsed + 40) * n / total);
      if (k >= n) return finish();
      var tick = Math.floor(elapsed * .06);
      if (k > at && tick > slot) {
        at = k;
        slot = tick;
        try { paint(text.slice(0, cuts ? cuts[k] : k)); }
        catch (_) { finish(); return; }
      }
      if (!over) frame = requestAnimationFrame(step);
    }
    if (n < 2 || !(total > 0) || !window.requestAnimationFrame || calm()) finish();
    else {
      live.add(finish);
      timer = setTimeout(finish, total + 350);
      step(start);
    }
    return finish;
  }
  function all() { Array.from(live).forEach(function (f) { f(); }); }
  function setVisible(active) {
    visible = active;
    if (!active) all();
  }
  if (window.WOS?.onVisibility) window.WOS.onVisibility(setVisible);
  else {
    document.addEventListener('wos:covered', function () { setVisible(false); });
    document.addEventListener('wos:uncovered', function () { setVisible(true); });
  }
  document.addEventListener('visibilitychange', function () { if (document.hidden) all(); });
  document.addEventListener('wos:hidden', all);
  window.addEventListener('wos:motion',()=>{if(calm())all();});
  window.addEventListener('pagehide', all);
  window.YWReveal = { ok: ok, run: run, finishAll: all };
})();
