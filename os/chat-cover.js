/* 水影（tide）的封面與兩個人的名片（WARMTH OS · 一對一聊天）
   只在 html[data-chat-style="tide"] 時動作：聊天室上緣放一張水面封面，名片壓在封面下緣（我和 TA 的頭像、名字、TA 自己的簽名、最多三個標籤）。
   - 資料都是真的：沒有簽名就不留那一行，沒有標籤就不放標籤。
   - 停在最新、或捲到最前面的時候展開；往上翻舊訊息、打字、開表情面板時，收成一條頂欄（返回、好感、美化、通話、視訊一直都在）。
   - 收合只動 transform／opacity：訊息列表自己留著上緣的空位，捲動位置不會被推動（捲動歸 os/chat-scroll.js 管）。
   - 展開最多佔畫面高度的 35%；太矮的畫面（橫放的手機）就只用頂欄。
   換到別的排版時，節點、屬性、變數、監聽全部拿掉。樣式在 os/chat-styles/tide.css。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || !W.adapt || window.__tideCover) return;
  window.__tideCover = true;
  var R = document.documentElement, BAR = 64, LAP = 30;   // 頂欄高度、名片蓋住封面的高度

  function tagsOf(d) {
    var g = d && d.tags, list = Array.isArray(g) ? g : g && Array.isArray(g.core) ? g.core : [];
    list = list.map(function (x) { return String(x && typeof x === 'object' ? x.name || x.t || '' : x || '').trim(); });
    if (!list.some(Boolean) && d && typeof d.personality === 'string') {   // 個性欄寫成一串關鍵字的才拿來用，寫成句子的不切
      var p = d.personality.split(/[、，,／\/;；|\n]+/).map(function (x) { return x.trim(); }).filter(Boolean);
      if (p.length > 1 && p.every(function (x) { return x.length <= 6; })) list = p;
    }
    return list.filter(function (x, i) { return x && x.length <= 14 && list.indexOf(x) === i; }).slice(0, 3);
  }

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.renderVals !== 'function' || inst.__tideCover) return;
    inst.__tideCover = true;
    var el = null, list = null, last = null, key = '', open = null, raf = 0, ro = null, pad = 0, wasEnd = null;

    function room() { return document.querySelector('.cr-room'); }
    function wanted(r) { return !!r && R.getAttribute('data-chat-style') === 'tide' && !r.matches('.cs-dark, .ts-on, .ct-active'); }
    function q(s) { return el.querySelector(s); }
    function build(r) {
      el = document.createElement('div'); el.className = 'tc';
      el.innerHTML = '<i class="tc-pic" aria-hidden="true"></i><div class="tc-card"><button type="button" class="tc-who"><span class="tc-avs" aria-hidden="true"><i class="tc-a tc-me"></i><i class="tc-a tc-ta"></i></span><b class="tc-n"></b></button><p class="tc-q"></p><div class="tc-tags"></div></div>';
      q('.tc-who').addEventListener('click', function () { var b = document.querySelector('.cr-room .cr-who'); if (b) b.click(); });
      r.appendChild(el);
      if (window.ResizeObserver) { ro = new ResizeObserver(function () { key = ''; later(); }); ro.observe(r); }
    }
    function attach() {
      var l = document.getElementById('msglist'); if (l === list) return;
      if (list) list.removeEventListener('scroll', later);
      list = l; if (l) l.addEventListener('scroll', later, { passive: true });
    }
    function clear() {
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (ro) { ro.disconnect(); ro = null; }
      if (list) { list.removeEventListener('scroll', later); list = null; }
      if (el) { el.remove(); el = null; }
      ['--tc-c', '--tc-h', '--tc-pad'].forEach(function (k) { R.style.removeProperty(k); });
      R.removeAttribute('data-tc'); key = ''; open = null; pad = 0;
    }
    function fill(r) {
      var v = last; if (!v) return;
      var who = inst.state.who, ch = (inst.__live && inst.__live.charOf && inst.__live.charOf[who]) || {}, d = ch.data || {};
      var sig = String(d.signature || d.tagline || '').trim(), tags = tagsOf(d), k = [who, v.name, sig, tags.join('|'), v.bg, v.mark, v.meBg, v.meMark, r.clientHeight, r.clientWidth, document.fonts && document.fonts.status].join('\n');
      if (k === key) return; key = k;
      q('.tc-n').textContent = v.name; q('.tc-who').setAttribute('aria-label', '查看 ' + v.name + ' 的資料卡');
      [['.tc-ta', v.bg, v.ink, v.mark], ['.tc-me', v.meBg, v.meInk, v.meMark]].forEach(function (a) { var n = q(a[0]); n.style.background = a[1] || ''; n.style.color = a[2] || ''; n.textContent = a[3] || ''; });
      q('.tc-q').textContent = sig; q('.tc-q').hidden = !sig;
      var t = q('.tc-tags'); t.textContent = ''; t.hidden = !tags.length;
      tags.forEach(function (x) { var s = document.createElement('span'); s.textContent = x; t.appendChild(s); });
      if (!R.hasAttribute('data-tc')) { wasEnd = atEnd(); R.setAttribute('data-tc', 'open'); }   // 上緣的空位要先算進去，才捲得到真正的底
      var H = r.clientHeight, body = q('.tc-card').offsetHeight - LAP, cover = Math.min(H * .35 - body, r.clientWidth > 640 ? 190 : 156);
      var fits = cover >= 58, end = wasEnd === null ? atEnd() : wasEnd, total = fits ? Math.floor(cover) + body : BAR; pad = total - BAR;
      R.style.setProperty('--tc-c', Math.max(58, Math.floor(cover)) + 'px'); R.style.setProperty('--tc-h', total + 'px'); R.style.setProperty('--tc-pad', pad + 'px');
      wasEnd = null; if (end && list) list.scrollTop = list.scrollHeight;
    }
    function atEnd() { return !!list && list.scrollHeight - list.scrollTop - list.clientHeight < 40; }
    function decide() {
      if (!list) return;
      var top = list.scrollTop, below = list.scrollHeight - top - list.clientHeight, a = document.activeElement, want = open;
      if (pad <= 0 || (a && a.id === 'draft') || list.clientHeight - pad < 240 || room().querySelector('.emop, .stkp')) want = false;
      else if (below < 40 || top < pad * .4) want = true;
      else if (below > 90 && top > pad * .8) want = false;
      if (want === null) want = true;
      if (want !== open || !R.hasAttribute('data-tc')) { open = want; R.setAttribute('data-tc', want ? 'open' : 'bar'); q('.tc-card').inert = !want; }
    }
    function sync() {
      raf = 0; var r = room();
      if (!wanted(r)) { if (el || R.hasAttribute('data-tc')) clear(); return; }
      if (el && el.parentNode !== r) clear();
      if (!el) build(r);
      attach(); fill(r); decide();
    }
    function later() { if (!raf) raf = requestAnimationFrame(sync); }

    var prev = inst.renderVals;
    inst.renderVals = function () {
      var v = prev.apply(this, arguments);
      try { if (v && v.npc) { last = { name: v.npc.name, bg: v.npc.bg, ink: v.npc.ink, mark: v.npc.mark, meBg: v.dz && v.dz.meBg, meInk: v.dz && v.dz.meInk, meMark: v.dz && v.dz.meMark }; if (el || R.getAttribute('data-chat-style') === 'tide') later(); } } catch (e) { console.warn('[chat-cover]', e); }
      return v;
    };
    addEventListener('wcs:change', later);
    document.addEventListener('focusin', function (e) { if (el && e.target && e.target.id === 'draft') later(); });
    document.addEventListener('focusout', function (e) { if (el && e.target && e.target.id === 'draft') setTimeout(later, 120); });   // 等鍵盤收完再展開
    if (R.getAttribute('data-chat-style') === 'tide') { try { inst.setState({}); } catch (e) { /* 還沒掛上，下一次畫的時候會補 */ } }
  });
})();
