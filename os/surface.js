/* 全站面板與強調色（window.YWSurface）：介面工作室「配色」的「面板透明度」「背景模糊」「強調色用到全部畫面」。
 *
 * 存在 localStorage['warmth.ui.surface'] ＝ { v: 1, op: 50–100, blur: 0–36, acc: '#RRGGBB', c: { l: {變數: 值}, d: {…} } }
 *   op／blur／acc 沒設＝照系統配色原本的；c 是這支先算好的強調色變數（淺色、深色各一組，對比不夠的已經調過），
 *   各畫面的 os/bridge.js 與外殼 warmth-os.js 只負責照著放上去，不用每一頁都載這支。
 * 蓋的變數：--wk-surface、--wk-glass、--wk-glass-blur；--wk-acc 一組、--wk-btn 一組。不動 --wk-blur（會捲動的卡片一直不模糊，iPhone 才不卡）。
 * 簡化特效（html.wk-lite）、流暢優先與系統的「減少透明」：透明度與模糊不套用，維持實色。 */
(function () {
  'use strict';
  if (window.YWSurface) return;
  var KEY = 'warmth.ui.surface', K = function () { return window.YWLook; };
  function num(v, a, b) { var n = typeof v === 'number' ? v : NaN; return isFinite(n) ? Math.round(Math.min(b, Math.max(a, n))) : null; }
  function hex(v) { return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toUpperCase() : ''; }
  /** 任何來源（美化碼、舊資料）都過這裡；c 一律重算，不收外面給的 */
  function clean(o) {
    o = o && typeof o === 'object' ? o : {};
    var r = { v: 1 }, op = num(o.op, 50, 100), bl = num(o.blur, 0, 36), a = hex(o.acc);
    if (op != null) r.op = op; if (bl != null) r.blur = bl; if (a) { r.acc = a; r.c = { l: vars(a, false), d: vars(a, true) }; }
    return r;
  }
  /** 一個強調色 → 淺色／深色畫面各要用的變數。字、圖示對底 ≥ 4.5:1，填色 ≥ 3:1；按鈕用原色，按鈕上的字挑讀得清楚的 */
  function vars(a, dark) {
    var k = K(), G = dark ? ['#1E242E', '#2C3442', '#343D4C'] : ['#FFFFFF', '#E9EEF4', '#F1F4F8'], text = push(a, G, 4.5, dark), fill = push(a, G, 3, dark), btn = push(a, G.slice(0, 1), 1.25, dark);
    var ink = k.inkFor(k.mix(btn, '#0E1420', 0.82), [btn], 5); if (k.contrast(ink, btn) < 5) ink = k.contrast('#FFFFFF', btn) > k.contrast('#0E1420', btn) ? '#FFFFFF' : '#0E1420';
    var n = k.hx(text), soft = 'rgba(' + n.join(', ') + ', ' + (dark ? 0.17 : 0.12) + ')', sh = k.mix(btn, '#0E1420', 0.45), s = k.hx(sh);
    return {
      '--wk-acc': text, '--wk-acc-2': text, '--wk-acc-soft': soft, '--wk-acc-fill': fill, '--wk-acc-grad': 'linear-gradient(' + btn + ', ' + btn + ')',
      '--wk-acc-ink': k.inkFor(ink, [text, btn].filter(function (c) { return k.contrast(ink, c) >= 2 || c === btn; }), 4.5), '--wk-btn': btn, '--wk-btn-ink': ink,
      '--wk-btn-shadow': 'inset 0 -4px 8px rgba(' + s.join(', ') + ', .3), inset 0 1.5px 0 rgba(255, 255, 255, ' + (dark ? 0.34 : 0.6) + '), 0 8px 16px -10px rgba(' + s.join(', ') + ', .5)'
    };
  }
  /** 同一個色相往深（淺色畫面）或往亮（深色畫面）推，直到跟每一個底都有 min 的對比 */
  function push(c, bgs, min, dark) {
    var k = K(), H = k.toHsl(c), worst = function (x) { return Math.min.apply(null, bgs.map(function (b) { return k.contrast(x, b); })); };
    if (worst(c) >= min) return c;
    for (var i = 1; i <= 50; i++) { var x = k.hsl(H.h, H.s, dark ? Math.min(97, H.l + i * 2) : Math.max(3, H.l - i * 2)); if (worst(x) >= min) return x; }
    return dark ? '#FFFFFF' : '#0E1420';
  }
  function get() { var o = null; try { o = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { o = null; } return clean(o); }
  function set(patch) {
    var o = clean(Object.assign(get(), patch)), none = o.op == null && o.blur == null && !o.acc;
    Object.keys(patch).forEach(function (k) { if (patch[k] == null || patch[k] === '') delete o[k]; }); if (!o.acc) delete o.c;
    none = o.op == null && o.blur == null && !o.acc;
    try { if (none) localStorage.removeItem(KEY); else localStorage.setItem(KEY, JSON.stringify(o)); } catch (e) { return false; }
    try { window.dispatchEvent(new StorageEvent('storage', { key: KEY, newValue: none ? null : JSON.stringify(o), storageArea: localStorage })); } catch (e) { /* 舊瀏覽器 */ }
    return true;
  }
  /** 強調色被調過多少（給畫面說明用） */
  function note(a) { a = hex(a); if (!a) return ''; var l = vars(a, false), d = vars(a, true), t = []; if (l['--wk-acc'] !== a) t.push('淺色畫面的字會用深一點的 ' + l['--wk-acc']); if (d['--wk-acc'] !== a) t.push('深色畫面的字會用亮一點的 ' + d['--wk-acc']); return t.length ? t.join('；') + '，才看得清楚' : ''; }
  /** 這台現在會不會畫透明與模糊 */
  function solid() { try { return document.documentElement.classList.contains('wk-lite') || localStorage.getItem('warmth.lowpower') === '1' || matchMedia('(prefers-reduced-transparency: reduce)').matches; } catch (e) { return false; } }
  window.YWSurface = { get: get, set: set, clean: clean, vars: vars, note: note, solid: solid, KEY: KEY };
})();
