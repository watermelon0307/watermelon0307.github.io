/* 氣泡造型庫（window.YWBubbleShapes）：郵票、撕紙、票根、雲朵……二十多種。顏色仍用使用者選的，這裡只管輪廓、線條與裝飾。
 *
 * 用到才載；樣式在 os/bubble-shapes.css（聊天室、氣泡實驗室、這裡的預覽共用同一份，看到的就是用起來的樣子）。
 *   list                       分好組的清單 [{ id, n, items: [{ id, n, tails }] }]；tails＝這個造型可以配哪些尾巴
 *   css()                      載入樣式，回傳 Promise<有沒有載到>
 *   sample(id, colors, opt)    一小段可以直接放進卡片的預覽（左右各一顆）；opt { tail, text: [對方的字, 我的字] }
 *   picker(host, o)            分組的造型選擇器；o { value, colors, onPick(id), all: true＝全部攤開不分頁, extra, hide }，回傳 { update(o), destroy() }
 * colors 可以給 look-kit 的氣泡欄位（th thInk mi mi2 miInk fill）、它算好的成品（thBg thInk miBg miInk …）或聊天室的變數（tb ti mb mi …）。
 * 造型存在氣泡資料的 shape 欄位（look-kit.js 的 SHAPES 是同一份代號）；沒有這個欄位＝照舊的樣子。 */
(function () {
  'use strict';
  if (window.YWBubbleShapes) return;
  var ALL = ['none', 'dot', 'sharp'], DOT = ['none', 'dot'], NO = ['none'];
  var list = [
    { id: 'base', n: '基本', items: [['round', '圓角', ['none', 'dot', 'sharp', 'corner']], ['pill', '膠囊', ALL], ['leaf', '葉片', ALL], ['pillow', '枕頭', DOT], ['bevel', '切角', DOT], ['frame', '方框', DOT]] },
    { id: 'hand', n: '手作', items: [['stamp', '郵票', NO], ['torn', '撕紙', NO], ['sticky', '便利貼', NO], ['stitch', '縫線', ALL], ['coupon', '虛線剪裁', NO], ['lace', '蕾絲', NO], ['tag', '吊牌', NO], ['sketch', '手繪線', DOT]] },
    { id: 'print', n: '印刷與復古', items: [['misprint', '錯位套印', NO], ['double', '雙框', DOT], ['comic', '漫畫格', NO], ['pixel', '像素階梯', NO], ['ticket', '票根', NO], ['film', '底片', NO], ['window', '小視窗', NO]] },
    { id: 'fun', n: '有趣', items: [['cloud', '捲捲雲', NO], ['drop', '水滴尾巴', NO], ['jelly', '果凍高光', ALL], ['ribbon', '絲帶角', NO], ['star', '星星角貼', NO], ['ears', '小耳朵', NO]] }
  ].map(function (g) { return { id: g.id, n: g.n, items: g.items.map(function (x) { return { id: x[0], n: x[1], tails: x[2] }; }) }; });
  // 有自己輪廓的造型：氣泡原本的底收起來，由 CSS 另外畫一層（ob-sk）
  var CUT = ' pillow bevel torn sticky stamp lace tag misprint comic pixel ticket film cloud ', by = {};
  list.forEach(function (g) { g.items.forEach(function (x) { by[x.id] = x; }); });
  function has(id) { return typeof id === 'string' && Object.prototype.hasOwnProperty.call(by, id); }

  var self = document.currentScript || document.querySelector('script[src*="bubble-shapes.js"]'), href = self && self.src ? self.src.replace(/bubble-shapes\.js/, 'bubble-shapes.css') : 'bubble-shapes.css', wait = null;
  function css() {
    var l = document.getElementById('bsh-css');
    if (l && l.dataset.ok) return Promise.resolve(true);
    if (wait) return wait;
    return (wait = new Promise(function (res) {
      if (!l) { l = document.createElement('link'); l.id = 'bsh-css'; l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); }
      l.addEventListener('load', function () { l.dataset.ok = '1'; wait = null; res(true); }); l.addEventListener('error', function () { l.remove(); wait = null; res(false); });   // 下次再試
      if (l.sheet) { l.dataset.ok = '1'; wait = null; res(true); }
    }));
  }

  // ---------- 顏色 ----------
  function safe(v) { v = String(v == null ? '' : v); return v.length < 400 && !/url\s*\(|image|src\s*\(|[<>\\"'@;{}&]/i.test(v) ? v : ''; }
  function vars(c) {
    c = c || {}; var s = c, K = window.YWLook, o;
    if (c.tb || c.mb) o = c;
    else {
      if (!c.thBg && !c.miBg && c.th && K && K.chatBub) { var cb = K.chatBub(c).s; s = cb[c.ground] || cb.l; }
      var th = s.thBg || c.th || '#FFFFFF', mi = s.miBg || (c.fill === 'grad' && c.mi2 ? 'linear-gradient(135deg, ' + c.mi + ', ' + c.mi2 + ')' : c.mi) || '#AFC6DD';
      o = { tb: th, ti: s.thInk || '#27313D', ts: s.thSh, tl: s.thOl, tt: s.thTail || (/^#/.test(th) ? th : ''), mb: mi, mi: s.miInk || '#1F3650', ms: s.miSh, ml: s.miOl, mt: s.miTail || c.mi2 || c.mi };
      if (+s.r) o.r = s.r + 'px'; if (+s.pad) { o.pv = Math.round(s.pad * 0.9) + 'px'; o.ph = Math.round(s.pad * 1.4) + 'px'; }
    }
    var t = '';
    ['tb', 'ti', 'ts', 'tl', 'tt', 'mb', 'mi', 'ms', 'ml', 'mt', 'r', 'rm', 'pv', 'ph'].forEach(function (k) { var v = safe(o[k]); if ((k === 'tl' || k === 'ml') && v === 'none') v = '0'; if (v) t += '--ob-' + k + ':' + v + ';'; });
    return { css: t, line: /^(transparent|rgba\(0, ?0, ?0, ?0\))$/.test(String(o.mb)) };
  }
  /** 套在外層的 class。沒有造型（或圓角）就不加：照原本的規則畫 */
  function cls(id, tail, line) { return !has(id) || id === 'round' ? '' : ' ob-s ob-s-' + id + (CUT.indexOf(' ' + id + ' ') >= 0 ? ' ob-sk' : '') + (line ? ' ob-sl' : '') + (tail && tail !== 'none' && by[id].tails.indexOf(tail) >= 0 ? ' ob-st-' + tail : ''); }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function sample(id, colors, opt) {
    opt = opt || {}; css();
    var v = vars(colors), t = opt.text || ['在嗎', '嗯，我在'];
    return '<span class="bsh' + cls(id, opt.tail, v.line) + (opt.beak ? ' bsh-beak' : '') + '" style="' + v.css + '" aria-hidden="true">' +
      '<span class="bsh-r them g-first g-last"><span class="bsh-b"><span class="bsh-t"></span>' + esc(t[0]) + '</span></span><span class="bsh-r me g-first g-last"><span class="bsh-b"><span class="bsh-t"></span>' + esc(t[1]) + '</span></span></span>';
  }

  // ---------- 選擇器 ----------
  function picker(host, o0) {
    var o = Object.assign({}, o0), root = document.createElement('div'), tab = '', dead = false, uid = 'bshp' + Math.random().toString(36).slice(2, 7);
    root.className = 'bshp'; host.appendChild(root);
    function groups() {
      var hide = o.hide || [];
      return list.map(function (g) { return { id: g.id, n: g.id === 'print' && !o.all ? '印刷' : g.n, full: g.n, items: (g.id === 'base' && o.extra || []).concat(g.items.filter(function (x) { return hide.indexOf(x.id) < 0; })) }; });
    }
    function card(x, on, stop) {
      return '<button type="button" class="bshp-c" role="radio" data-s="' + esc(x.id) + '" aria-checked="' + on + '" aria-label="氣泡形狀：' + esc(x.n) + '" tabindex="' + (stop ? 0 : -1) + '"><span class="bshp-s">' + (x.html || sample(x.id, o.colors, { text: ['嗨', '你好'] })) + '</span><b>' + esc(x.n) + '</b><i aria-hidden="true"></i></button>';
    }
    function draw() {
      if (dead) return;
      var G = groups(), cur = G.filter(function (g) { return g.items.some(function (x) { return x.id === o.value; }); })[0], act = document.activeElement, back = root.contains(act) ? (act.dataset.s ? '[data-s="' + act.dataset.s + '"]' : act.dataset.t ? '[data-t="' + act.dataset.t + '"]' : '') : '';
      if (!tab) tab = (cur || G[0]).id;
      root.innerHTML = (o.all ? '' : '<div class="bshp-tabs" role="tablist" aria-label="造型分組">' + G.map(function (g) { return '<button type="button" role="tab" id="' + uid + g.id + '" data-t="' + g.id + '" aria-controls="' + uid + 'p" aria-selected="' + (g.id === tab) + '" aria-label="' + g.full + '" tabindex="' + (g.id === tab ? 0 : -1) + '">' + g.n + '</button>'; }).join('') + '</div>') +
        G.filter(function (g) { return o.all || g.id === tab; }).map(function (g) {
          var hit = g.items.some(function (x) { return x.id === o.value; });
          return (o.all ? '<div class="bshp-h">' + g.n + '</div>' : '<div role="tabpanel" id="' + uid + 'p" aria-labelledby="' + uid + g.id + '">') + '<div class="bshp-g" role="radiogroup" aria-label="' + g.full + '的造型">' + g.items.map(function (x, i) { var on = x.id === o.value; return card(x, on, on || (!hit && !i)); }).join('') + '</div>' + (o.all ? '' : '</div>');
        }).join('');
      var f = back && root.querySelector(back); if (f) f.focus({ preventScroll: true });
    }
    function pick(id) { if (o.value !== id) { o.value = id; draw(); } if (typeof o.onPick === 'function') o.onPick(id); }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || !root.contains(b)) return;
      if (b.dataset.t) { tab = b.dataset.t; draw(); } else if (b.dataset.s) pick(b.dataset.s);
    });
    root.addEventListener('keydown', function (e) {
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], b = e.target.closest('button'); if (!d || !b) return;
      var all = [].slice.call(b.parentNode.children), n = all[(all.indexOf(b) + d + all.length) % all.length]; e.preventDefault(); e.stopPropagation();
      n.focus(); if (n.dataset.t) { tab = n.dataset.t; draw(); } else pick(n.dataset.s);
    });
    draw(); css();
    return {
      update: function (n) { var was = o.value; Object.assign(o, n); if (o.value !== was) tab = ''; draw(); },
      destroy: function () { dead = true; root.remove(); }
    };
  }

  window.YWBubbleShapes = { list: list, has: has, name: function (id) { return has(id) ? by[id].n : ''; }, ready: false, css: css, cls: cls, sample: sample, picker: picker };
})();
