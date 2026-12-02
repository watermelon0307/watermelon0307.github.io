/* 餘溫 WARMTH · 語音設定頁最下面的「唱歌實驗」入口（試唱實驗、家裡的錄音室）
   加到主畫面的餘溫沒有網址列，打不了 ?singlab、?pcstudio，所以在 App 裡給一個點得到的地方。
   不改 voice.js（唱歌第二階段在改它）：voice.js 每次重畫 #main 之後，這裡把一小段接在最後面。
   sing2 合併後，協調者可以把這兩列搬進 voice.js 的唱歌區塊，再拿掉這個檔和 Voice.html 那一行。 */
(function () {
  'use strict';
  var W = window.WOS, TOP = (function () { try { void window.top.document; return window.top; } catch (e) { return window; } })();
  if (!W || !W.go) return;   // 不在餘溫裡：voice.js 自己會說要從設定打開
  var ID = 'sing-entry';
  var css = document.createElement('style');
  css.textContent = '.sge .vchar{cursor:pointer}.sge .vchar .t{text-align:left}' +
    '.sge .ic{flex:none;width:44px;height:44px;border-radius:50%;display:grid;place-items:center;box-shadow:inset 0 0 0 1px var(--line)}' +
    '.sge .ic svg{width:19px;height:19px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}' +
    '.sge .chev{flex:none;width:16px;height:16px;fill:none;stroke:var(--dim);stroke-width:2;stroke-linecap:round;stroke-linejoin:round}';
  document.head.appendChild(css);
  var ROW = function (act, icon, title, sub) {
    return '<button type="button" class="vchar" data-sge="' + act + '"><span class="ic" aria-hidden="true">' + icon + '</span><span class="t"><b>' + title + '</b><span>' + sub + '</span></span>' +
      '<svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button>';
  };
  function html() {
    var pc = !!(TOP.YWPCStudio && TOP.YWPCStudio.open);
    return '<h3 class="sec"><i></i>唱歌實驗<em>SINGING LAB</em><b></b></h3>' +
      '<div class="gc list">' +
      ROW('lab', '<svg viewBox="0 0 24 24"><path d="M9 3h6M10 3v6L5 18a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3"/><path d="M7.5 14h9"/></svg>', '試唱實驗（進階）', '先花一點 credits，聽聽 TA 能不能唱') +
      (pc ? ROW('pc', '<svg viewBox="0 0 24 24"><rect x="3.5" y="4.5" width="17" height="11" rx="1.5"/><path d="M9 19.5h6M12 15.5v4"/></svg>', '家裡的錄音室', '電腦開機時，把你的歌換成 TA 的聲音') : '') +
      '</div>';
  }
  function ensure() {
    var m = document.getElementById('main');
    if (!m || !document.getElementById('ringsec')) return;   // 還在讀取，或讀不到設定
    var el = document.getElementById(ID);
    if (el && el.parentNode === m && m.lastElementChild === el) return;
    if (!el) { el = document.createElement('div'); el.id = ID; el.className = 'sge'; el.innerHTML = html(); }
    m.appendChild(el);
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-sge]');
    if (!b) return;
    var a = b.getAttribute('data-sge');
    if (a === 'lab') W.go('SingLab.html', b);
    else if (a === 'pc') { try { TOP.YWPCStudio.open({}); } catch (err) { /* 外殼還沒好 */ } }
  });
  var m = document.getElementById('main');
  if (m && window.MutationObserver) new MutationObserver(ensure).observe(m, { childList: true });
  ensure();
})();
