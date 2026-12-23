/* 朋友圈裡的次元小窩（os/Moments.dc.html，在 moments/boot.js 之後載入）。
   底下多一格「小窩」，按了把 os/Anima.html 整頁疊上來；沒登入、離線也打得開。
   入口：底部的「小窩」、網址 #nest、#nest=oc（主畫面圖示、搜尋、連結都走這裡，見 warmth-os.js 的 MERGED）。
   返回：先讓小窩自己退一層，退到底才收起來。從別的地方直接開小窩的，收起來就回到那個地方，不會多停在朋友圈一次。 */
(function () {
  var W = window.WOS; if (!W || !W.adapt) return;
  var box = null, fr = null, emb = null, on = false, straight = false, idle = 0, born = /^#nest\b/.test(location.hash);
  var css = document.createElement('link'); css.rel = 'stylesheet'; css.href = 'moments/nest.css'; document.head.appendChild(css);
  function root() { return document.getElementById('mroot'); }
  function open(from) {
    var r = root(); if (!r) return; clearTimeout(idle); straight = from === 'link'; var tab = straight && (/^#nest=(\w+)/.exec(location.hash) || [])[1];   // #nest=oc：直接到那一頁（home、cards、list、archive、oc）
    if (!box) {
      box = document.createElement('div'); box.className = 'mnest'; fr = document.createElement('iframe'); fr.title = '次元小窩'; fr.src = 'Anima.html' + (tab ? '#' + tab : '');
      box.appendChild(fr); r.appendChild(box); emb = W.embedFrame(fr, { close: function () { leave(); }, ready: function () { box && box.classList.add('ok'); } });
      fr.addEventListener('load', function () { setTimeout(function () { box && box.classList.add('ok'); }, 60); });
    } else { if (box.parentNode !== r) r.appendChild(box); if (tab) try { fr.contentWindow.AnimaNest.show(tab); } catch (e) { /* 還沒載好 */ } }
    on = true; emb.show(true); box.style.display = ''; box.classList.toggle('now', straight); void box.offsetWidth; box.classList.add('on');
    try { document.activeElement && document.activeElement.blur(); fr.contentWindow.focus(); } catch (e) { /* 還沒載好 */ }
  }
  function hide(quick) {
    if (!on) return; on = false; straight = false; emb.show(false); box.classList.toggle('now', !!quick); box.classList.remove('on'); var b = box;
    setTimeout(function () { if (!on && b) b.style.display = 'none'; }, quick ? 0 : 260);
    if (/^#nest/.test(location.hash)) { try { history.replaceState(history.state, '', location.pathname + location.search); } catch (e) { /* 略過 */ } }
    idle = setTimeout(function () { if (!on && box) { emb.drop(); box.remove(); box = fr = emb = null; } }, 90000);   // 一分半沒回來就放掉，省記憶體
  }
  /** 小窩裡的返回鍵按到底 */
  function leave() { var back = straight; hide(back); if (back) W.back(); }
  var prev = W.handleBack, had = W.hasBack;
  W.handleBack = function () {
    if (!on) return prev ? prev.apply(W, arguments) : false;
    var w = null; try { w = fr.contentWindow.WOS; } catch (e) { w = null; }
    try { if (w && w.handleBack && w.handleBack()) return true; } catch (e) { /* 那一頁還沒好 */ }
    if (straight) { hide(true); return false; } hide(); return true;
  };
  W.hasBack = function () { return on ? true : had ? had.apply(W, arguments) : true; };
  /** 左緣往右拖：小窩裡還有上一頁就拉那一頁；退到底了，拉的是整個小窩（從別處直接開的就讓外殼拉整個視窗） */
  var oldDrag = W.nestDrag;
  W.nestDrag = function () {
    if (!on) return oldDrag ? oldDrag.apply(W, arguments) : null;
    var d = null; try { d = fr.contentWindow.WOS.nestDrag(); } catch (e) { d = null; }
    if (d || straight) return d;
    var b = box; b.style.transition = 'none';
    return { move: function (p) { b.style.transform = 'translate3d(' + (Math.max(0, Math.min(1, p)) * 100).toFixed(1) + '%,0,0)'; }, end: function (p, v) {
      var go = p > 0.33 || v > 0.0009; b.style.transition = 'transform .2s cubic-bezier(.2,.8,.2,1)'; b.style.transform = go ? 'translate3d(100%,0,0)' : 'none';
      setTimeout(function () { if (go) hide(true); b.style.transition = b.style.transform = ''; }, 210); } };
  };
  function route() { if (/^#nest\b/.test(location.hash)) { if (!on || /=/.test(location.hash)) { open('link'); if (/=/.test(location.hash)) try { history.replaceState(history.state, '', '#nest'); } catch (e) { /* 略過 */ } } } else if (on && straight && location.hash) hide(true); }
  window.WMomentsNest = { open: open, close: hide, get on() { return on; } };
  W.adapt('Moments', function (inst) {
    if (!inst || inst.__nest || typeof inst.renderVals !== 'function') return; inst.__nest = true;
    var draw = inst.renderVals.bind(inst);
    inst.renderVals = function () { var v = draw(); if (v && v.dock && v.dock.modes) v.dock.modes = v.dock.modes.concat([{ n: '小窩', ic: 'M4 11.5 12 5l8 6.5V20h-5.5v-5h-5v5H4z', on: 'false', go: function () { open('dock'); } }]); return v; };
    try { inst.setState({}); } catch (e) { /* 還沒掛上去，等它自己畫 */ }
    addEventListener('wos:park', function () {   // 離開朋友圈就收起來。外殼照網址重用視窗：這個視窗是用 #nest 開的，就把 #nest 放回去，下次照樣直接進小窩
      if (on) hide(true); if (born && !location.hash) { try { history.replaceState(history.state, '', '#nest'); } catch (e) { /* 略過 */ } }
    });
    addEventListener('hashchange', route); document.addEventListener('wos:shown', route); setTimeout(route, 0);
  });
})();
