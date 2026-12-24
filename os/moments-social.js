/* 朋友圈跟著「Instagram」「X」這兩款排版時的樣子（照 2026-12-24 她給的截圖）：
   Instagram＝上面一排「＋／標題／愛心」、限時動態、滿版照片；X＝自己的頭像、分組當分頁、一則一則用細線隔開、右下角藍色圓鈕。
   兩款都有「通知」整頁和跟聊天同一條的分頁列。動態本身還是 Moments.dc.html 畫的，樣子在 os/skin/moments-social.css；
   這裡只畫上下兩條和通知頁，按讚、評論、發布、分組、設定都呼叫朋友圈原本的功能。其他排版什麼都不畫。 */
(function () {
  'use strict';
  var root = document.documentElement;
  function kind() { var k = root.getAttribute('data-chat-style'); return k === 'dusk' || k === 'ink' ? k : ''; }
  var D = {
    plus: 'M12 4v16M4 12h16', back: 'M15.500 4.500L8 12l7.500 7.500', down: 'M6 9l6 6 6-6', gear: 'M10.100 3.500h3.800l.5 2.500 1.600.950 2.400-.850 1.900 3.300-1.900 1.650v1.900l1.900 1.650-1.900 3.300-2.400-.850-1.600.950-.5 2.500h-3.800l-.5-2.500-1.600-.950-2.400.850-1.900-3.300 1.900-1.650v-1.900L3.700 9.400l1.900-3.300 2.400.850 1.600-.950zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
    heart: 'M12 20.500l-7.700-7.700a5 5 0 0 1 0-7.100 4.900 4.900 0 0 1 7 0l.7.700.700-.700a4.900 4.900 0 0 1 7 0 5 5 0 0 1 0 7.100z', chat: 'M12 3.500a8.500 8 0 0 0-3.500 15.300L8 21.500l4-2a8.500 8 0 0 0 0-16z', star: 'M12 2.500c.9 5.600 3.900 8.600 9.500 9.500-5.600.9-8.600 3.900-9.500 9.500-.9-5.600-3.900-8.600-9.500-9.500 5.600-.9 8.600-3.900 9.500-9.500z', bell: 'M12 3a7 7 0 0 0-7 6.300l-.9 8.300h15.800L19 9.300A7 7 0 0 0 12 3zM8.900 17.800a3.200 3.200 0 0 0 6.200 0'
  };
  function svg(k, fill) { return '<svg viewBox="0 0 24 24" aria-hidden="true" ' + (fill ? 'fill="currentColor"' : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"') + '><path d="' + D[k] + '"/></svg>'; }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function face(f, cls) { return '<span class="som-av ' + (cls || '') + '" style="background:' + esc(f.color) + ';color:' + esc(f.ink) + '">' + esc(f.mark) + '</span>'; }

  var C = null, box = null, sig = '', tab = 'all', fresh = 0, lastUn = 0, fns = {}, seen = '';
  function nested() { try { return window.parent !== window && !!(window.parent.WOS && window.parent.WOS.chatTab); } catch (e) { return false; } }
  function back() { if (window.WOS && window.WOS.back) window.WOS.back(); else history.back(); }

  // 從聊天的分頁列按「首頁」或「通知」進來：停在那一頁
  function want() {
    var v = ''; try { v = sessionStorage.getItem('warmth.mom.open') || ''; } catch (e) { v = ''; }
    if (!v || v === seen) return; seen = v;
    var p = v.split('|'); if (Date.now() - Number(p[1]) > 15000 || !C || !kind()) return;
    if (p[0] === 'notes') openNotes(); else if (C.state.panel === 'notes') C.setState({ panel: '' });
  }
  window.addEventListener('storage', function (e) { if (e.key === 'warmth.mom.open') want(); });

  function openNotes() { fresh = (C.state.data.unread || 0); tab = 'all'; fns.notes(); }

  function notes() {
    var c = C, d = c.state.data, n = -1;
    var L = d.notes.map(function (x, i) { return { x: x, isNew: i < fresh }; }).filter(function (o) { return tab === 'all' || (tab === 'rel' ? o.x.rel : o.x.kw); });
    var ig = kind() === 'dusk', h = '';
    L.forEach(function (o) {
      var x = o.x, w = c.WHO[x.by] || c.WHO.me, f = c.face(x.by), p = c.post(x.post), im = p && p.imgs && p.imgs[0], gone = x.post != null && !p; n++;
      var txt = x.like ? (ig ? '說你的動態讚。' : '說你的貼文讚') : gone ? '原動態已失效' : x.text || '', when = c.rel(x.at);
      var thumb = im ? '<i class="som-th" data-bg="' + esc(c.imgBg(im)) + '"></i>' : '';
      h += '<button type="button" class="som-n' + (o.isNew ? ' new' : '') + '" data-som="note" data-id="' + esc(x.id) + '">' + (ig
        ? face(f) + '<span class="t"><b>' + esc(w.who) + '</b>' + (x.like ? '' : x.kw ? '' : '留言：') + esc(txt) + ' <time>' + esc(when) + '</time></span>' + thumb
        : '<span class="k ' + (x.like ? 'l' : x.kw ? 's' : 'c') + '">' + svg(x.like ? 'heart' : x.kw ? 'star' : 'chat', 1) + '</span><span class="t">' + face(f) + '<span class="w"><b>' + esc(w.who) + '</b><time>' + esc(when) + '</time></span><span class="x">' + esc(txt) + '</span></span>' + thumb) + '</button>';
    });
    return h || '<p class="som-none">' + (tab === 'key' ? '還沒有人提到你設定的關鍵字。' : '還沒有通知。') + '</p>';
  }

  function chrome(cmp, out) {
    var s = cmp.state, K = kind(), ig = K === 'dusk', un = s.data.unread || 0, me = cmp.face('me'), np = s.panel === 'notes';
    var bk = nested() ? '' : '<button type="button" class="som-b" data-som="back" aria-label="返回">' + svg('back') + '</button>';
    var mine = '<button type="button" class="som-me" data-som="menu" aria-label="更多功能">' + face(me) + '</button>', h = '';
    if (!np && ig) h += '<header class="som-top">' + bk + '<button type="button" class="som-b" data-som="new" aria-label="發布動態">' + svg('plus') + '</button><button type="button" class="som-t" data-som="menu" aria-haspopup="dialog"><span>' + esc(out.feedT) + '</span>' + svg('down') + '</button><button type="button" class="som-b r" data-som="notes" aria-label="通知">' + svg('heart') + (un ? '<i class="som-dot"></i>' : '') + '</button></header>';
    if (!np && !ig) h += '<header class="som-top">' + bk + mine + '<b class="som-t">首頁</b></header><div class="som-tabs ns" role="group" aria-label="好友分組">' + out.gchips.map(function (g, i) { return '<button type="button" data-som="g" data-i="' + i + '" aria-pressed="' + g.on + '"><span>' + esc(g.id === 'all' ? '為你推薦' : g.n) + '</span>' + (g.hasNw && g.on !== 'true' ? '<i class="som-dot"></i>' : '') + '</button>'; }).join('') + '<button type="button" class="p" data-som="gadd" aria-label="建立自訂分組">' + svg('plus') + '</button></div>';
    if (np) {
      h += '<section class="som-notes" role="dialog" aria-label="通知"><header class="som-top">' + (ig ? '<button type="button" class="som-b" data-som="nclose" aria-label="返回">' + svg('back') + '</button>' : bk + mine) + '<b class="som-t">通知</b><button type="button" class="som-b r" data-som="rules" aria-label="角色動態設定">' + svg('gear') + '</button></header>' +
        '<div class="som-tabs n" role="group" aria-label="通知種類">' + [['all', '全部'], ['rel', '優先'], ['key', '提及']].map(function (x) { return '<button type="button" data-som="nt" data-i="' + x[0] + '" aria-pressed="' + (tab === x[0]) + '">' + (x[0] === 'all' && !ig ? svg('bell') : '') + '<span>' + x[1] + '</span></button>'; }).join('') + '</div>' +
        '<div class="som-nl ns">' + notes() + (s.data.notes.length ? '<button type="button" class="som-clr" data-som="nclr">清空通知</button>' : '') + '</div></section>';
    }
    if (!ig) h += '<button type="button" class="som-fab" data-som="new" aria-label="發布動態">' + svg('plus') + '</button>';
    var navH = window.WCS && window.WCS.navTabs ? window.WCS.navTabs(face(me, 'cs-navav')) : '';
    return h + '<nav class="cs-nav som-nav" data-kind="bar" data-labels="0" aria-label="分頁" style="--n:5">' + navH + '</nav>';
  }

  function draw(cmp, out) {
    var s = cmp.state, d = s.data, K = kind(), un = d.unread || 0; C = cmp;
    if (un !== lastUn || lastUn === 0) { try { if ((localStorage.getItem('warmth.mom.un') || '0') !== String(un)) localStorage.setItem('warmth.mom.un', String(un)); } catch (e) { /* 略過 */ } lastUn = un; }
    fns = { notes: out.t.notes, g: out.gchips, gadd: out.gAdd };
    if (!K) { if (box) { box.remove(); box = null; sig = ''; } return; }
    if (!cmp.__relSo) {   // 時間寫法：Instagram「3小時」、X「3 小時」，都不寫「前」
      var rel0 = cmp.rel; cmp.__relSo = 1;
      cmp.rel = function (at) { var v = rel0.call(cmp, at), k = kind(); return !k ? v : k === 'dusk' ? v.replace(/\s|前$/g, '') : v.replace(/前$/, ''); };
      setTimeout(function () { cmp.setState({}); }, 0);
    }
    var fr = s.filter !== 'all', show = s.mode === 'time' && !s.page && !s.reply && !s.comp && !s.story && !s.view, feed = show && !fr;
    out.rootCls += ' som som-' + K + (s.mode === 'time' ? ' som-time' : '') + (fr ? ' som-fr' : '') + (s.sheet === 'post' ? ' som-dt' : '');
    if (feed && s.panel === 'notes') out.pn = Object.assign({}, out.pn, { on: false, notes: false });
    if (out.gchips) { var cur = out.gchips.filter(function (g) { return g.on === 'true'; })[0]; out.feedT = cur && cur.id !== 'all' ? cur.n : '朋友圈'; }
    var key = [K, feed, s.panel === 'notes', un > 0, tab, fresh, d.notes.length, d.notes[0] && d.notes[0].id, Math.floor(s.now / 6e4), nested(), JSON.stringify(cmp.face('me')).length, out.feedT, (out.gchips || []).map(function (g) { return g.n + g.on + g.nw; }).join()].join('|');
    requestAnimationFrame(function () {
      var r = document.getElementById('mroot'); if (!r || kind() !== K) return;
      if (!box) { box = document.createElement('div'); box.className = 'som-chrome'; box.addEventListener('click', click); }
      if (box.parentNode !== r) { r.appendChild(box); sig = ''; }
      if (sig !== key) {
        var old = box.querySelector('.som-tabs:not(.n)'), x = old ? old.scrollLeft : 0; sig = key;
        box.hidden = !feed; box.innerHTML = feed ? chrome(cmp, out) : '';
        var nt = box.querySelector('.som-tabs:not(.n)'); if (nt) nt.scrollLeft = x;
        Array.prototype.forEach.call(box.querySelectorAll('[data-bg]'), function (i) { i.style.background = i.getAttribute('data-bg'); i.removeAttribute('data-bg'); });
        var on = box.querySelector('[data-wx-tab="' + (s.panel === 'notes' && K === 'ink' ? '@Moments#notes' : '@Moments') + '"]'); if (on) { on.classList.add('on'); on.setAttribute('aria-current', 'page'); }
        var bl = box.querySelector('[data-wx-tab="@Moments#notes"]'); if (bl && un) bl.insertAdjacentHTML('beforeend', '<i class="bd">' + (un > 99 ? '99+' : un) + '</i>');
      }
      posts(r); want();
    });
  }

  function idOf(a) { var v = a.getAttribute('data-moment'), n = Number(v); return C.post(n) ? n : v; }
  // 每一則動態補上原本沒有的東西：說明文字前面的名字、「查看全部留言」、轉發鈕、多張照片的「1/6」
  function posts(r) {
    Array.prototype.forEach.call(r.querySelectorAll('article[data-moment]'), function (a) {
      var p = C.post(idOf(a)); if (!p) return;
      var tx = a.querySelector('.tx'), who = (C.WHO[p.by] || C.WHO.me).who, soc = a.querySelector('.soc'), g = a.querySelector('.grid'), acts = a.querySelector('.acts'), n = p.comments.length;
      if (tx && tx.getAttribute('data-who') !== who) tx.setAttribute('data-who', who);
      if (soc) { if (n > 2) soc.setAttribute('data-n', n); else soc.removeAttribute('data-n'); }
      if (g) { var m = (p.imgs || []).length; g.toggleAttribute('data-many', m > 1); if (m > 1 && !a.getAttribute('data-pg')) a.setAttribute('data-pg', '1/' + m); else if (m < 2) a.removeAttribute('data-pg'); }
      if (acts && !acts.querySelector('.som-rp')) { var b = document.createElement('button'); b.type = 'button'; b.className = 'act som-rp'; b.setAttribute('aria-label', '轉發'); acts.appendChild(b); }
    });
  }
  document.addEventListener('scroll', function (e) {
    var g = e.target; if (!kind() || !g.classList || !g.classList.contains('grid')) return;
    var a = g.closest('article'), n = g.querySelectorAll('button').length; if (a && n > 1) a.setAttribute('data-pg', Math.min(n, Math.round(g.scrollLeft / (g.clientWidth || 1)) + 1) + '/' + n);
  }, true);

  function toChat(k) {
    if (nested()) { window.parent.WOS.chatTab(k); back(); return; }
    try { sessionStorage.setItem('warmth.chat.tab', k); } catch (e) { /* 略過 */ }
    if (window.WOS && window.WOS.go) window.WOS.go('Main'); else location.href = 'Main.dc.html';
  }
  function click(e) {
    var n = e.target.closest('[data-wx-tab]'), b = e.target.closest('[data-som]'), c = C;
    if (n) {
      var k = n.getAttribute('data-wx-tab'), f = document.getElementById('mfeed');
      if (k === '@Moments') { if (c.state.panel) c.setState({ panel: '' }); else if (f) f.scrollTo({ top: 0, behavior: 'smooth' }); }
      else if (k === '@Moments#notes') openNotes();
      else toChat(k);
      return;
    }
    if (!b) return;
    var a = b.getAttribute('data-som'), i = b.getAttribute('data-i');
    if (a === 'back') back();
    else if (a === 'new') c.openComp();
    else if (a === 'menu') c.setState({ wxAs: 'feed', panel: '' });
    else if (a === 'notes') openNotes();
    else if (a === 'nclose') c.setState({ panel: '' });
    else if (a === 'rules') c.setState({ panel: 'rules' });
    else if (a === 'nt') { tab = i; c.setState({}); }
    else if (a === 'nclr') { c.setData(function (x) { return Object.assign({}, x, { notes: [] }); }); c.flash('已清空通知'); }
    else if (a === 'g') fns.g[Number(i)].go();
    else if (a === 'gadd') fns.gadd();
    else if (a === 'note') {
      var x = c.state.data.notes.filter(function (q) { return String(q.id) === b.getAttribute('data-id'); })[0], p = x && c.post(x.post);
      if (p) c.setState({ panel: '', sheet: 'post', arg: p.id }); else c.flash('動態已失效');
    }
  }
  // 轉發；點貼文（X）或留言的空白處（Instagram）打開整則
  document.addEventListener('click', function (e) {
    var K = kind(), a = K && e.target.closest && e.target.closest('article[data-moment]'); if (!a || !C) return;
    var id = idOf(a);
    if (e.target.closest('.som-rp')) { e.preventDefault(); C.repost(id); return; }
    if (C.state.sheet || e.target.closest('button,a,input,textarea,label')) return;
    if (K === 'ink' || e.target.closest('.soc')) C.setState({ sheet: 'post', arg: id });
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && C && kind() && C.state.panel === 'notes') C.setState({ panel: '' }); });
  window.addEventListener('wcs:change', function () { sig = ''; if (C) C.setState({}); });
  window.YWMomSo = { on: function () { return !!kind(); }, draw: draw };
})();
