/* 介面工作室的「元件」與「頭像框」（window.YWStudioView）：只有 os/Studio.dc.html 用，用到才載。
 *   mini(names)     元件預覽頁：一頁像真的小 App，十二種零件都在上面；畫法就是 os/ui-parts.css，跟套到 App 上的是同一份
 *   parts(host, o)  「元件」的操作區：八組整套、十二種零件逐項換；o { value, onPick(下一份), rad, onRad(數字) }，回傳 { update, open }
 *   frames(host, o) 聊天室戴的頭像框（warmth.chat.look 的 deco，和聊天室「外觀」是同一個設定）
 * 樣式在 os/skin/Studio.css 的「元件」一段。 */
(function () {
  'use strict';
  if (window.YWStudioView) return;
  // 跟 os/Main.dc.html 的 FRAMES 同一份（tools/look-test/studio-links.test.mjs 會對）
  var FRAMES = [{"k": "none", "n": "無"}, {"k": "white", "n": "白邊", "bg": "#FFFFFF", "m": "radial-gradient(farthest-side, transparent calc(100% - 2.2px), #000 calc(100% - 1.7000000000000002px))"}, {"k": "grad", "n": "夢幻", "bg": "conic-gradient(from 210deg, #FF9FBA, #C7B8FF, #8FD3FF, #FFE29A, #FF9FBA)", "m": "radial-gradient(farthest-side, transparent calc(100% - 2.6px), #000 calc(100% - 2.1px))"}, {"k": "rainbow", "n": "彩虹", "bg": "conic-gradient(#FF8FA3, #FFD36B, #9FE3C9, #8FD3FF, #C7B8FF, #FF8FA3)", "m": "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px))"}, {"k": "gold", "n": "金邊", "bg": "conic-gradient(#FFE29A, #C9922E, #FFF1C2, #B47B22, #FFE29A)", "m": "radial-gradient(farthest-side, transparent calc(100% - 2.6px), #000 calc(100% - 2.1px))"}, {"k": "neon", "n": "霓虹", "bd": "2px solid #7CF5DD", "sh": "0 0 8px #7CF5DD, inset 0 0 6px rgba(124,245,221,.8)"}, {"k": "dash", "n": "虛線", "bd": "2px dashed #FFC9D6"}, {"k": "dot", "n": "點點", "bd": "2.5px dotted #FFD36B"}, {"k": "double", "n": "雙環", "bd": "4px double #FFFFFF"}, {"k": "lace", "n": "蕾絲", "bg": "radial-gradient(circle, #FFFFFF 1.5px, transparent 1.9px) 0 0/5px 5px", "m": "radial-gradient(farthest-side, transparent calc(100% - 4px), #000 calc(100% - 3.5px))"}, {"k": "sakura", "n": "櫻花環", "bg": "repeating-conic-gradient(#FFC2D6 0 12deg, #FF8FB1 12deg 24deg)", "m": "radial-gradient(farthest-side, transparent calc(100% - 3px), #000 calc(100% - 2.5px))"}];
  var X = function () { return window.YWParts; };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
  function svg(d, w) { return '<svg viewBox="0 0 24 24" width="' + (w || 20) + '" height="' + (w || 20) + '" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var IC = { find: 'M11 4.5a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM20 20l-4.2-4.2', home: 'M4 11l8-6.5 8 6.5V20h-5.5v-5h-5v5H4z', chat: 'M4 12a8 7 0 1 1 3.5 5.8L4 19l1-3.6A6.8 6.8 0 0 1 4 12z', book: 'M5 5.5A1.5 1.5 0 0 1 6.5 4H19v14H6.5A1.5 1.5 0 0 0 5 19.5zM5 19.5A1.5 1.5 0 0 0 6.5 21H19', me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20c.8-3.6 3.8-5.6 7.5-5.6s6.7 2 7.5 5.6', ck: 'M5 12.5l4.5 4.5L19 7.5', dn: 'M6 9l6 6 6-6' };

  // ---------- 一種零件的小樣子 ----------
  function sw(on, h) { return '<i class="yv-sw' + (on ? ' on' : '') + '" data-ywp="sw" style="--ywp-h:' + (h || 24) + 'px"><b></b></i>'; }
  function av(t, n) { return '<span class="yv-av c' + (n || 0) + '" data-ywp="av">' + esc(t) + '</span>'; }
  var ONE = {
    btn: function () { return '<span class="yv-btn" data-ywp="btn">好的</span><span class="yv-btn gh" data-ywp="ghost">先不要</span>'; },
    sw: function () { return sw(1, 26) + sw(0, 26); },
    seg: function () { return '<span class="yv-seg" data-ywp="seg"><a class="on">今天</a><a>本週</a></span>'; },
    range: function () { return '<span class="yv-col"><input class="yv-rg" type="range" tabindex="-1" data-ywp="range" value="62" style="--ywp-v:62%"><span class="yv-pg" data-ywp="prog"><i style="width:44%"></i></span></span>'; },
    inp: function () { return '<span class="yv-inp" data-ywp="inp">' + svg(IC.find, 15) + '搜尋</span>'; },
    card: function () { return '<span class="yv-card sm" data-ywp="card"><b></b><i></i></span>'; },
    row: function () { return '<span class="yv-rows">' + [0, 1, 0].map(function (n, i) { return '<span class="yv-r1" data-ywp="row" data-ywp-n="' + n + '"' + (i === 2 ? ' data-ywp-end' : '') + '><i></i></span>'; }).join('') + '</span>'; },
    tab: function () { return '<span class="yv-tab sm" data-ywp="tab">' + ['home', 'chat', 'me'].map(function (k, i) { return '<a' + (i ? '' : ' class="on"') + '>' + svg(IC[k], 17) + '</a>'; }).join('') + '</span>'; },
    chip: function () { return '<span class="yv-chip on" data-ywp="chip" aria-pressed="true">開心</span><span class="yv-chip" data-ywp="chip">想念</span>'; },
    pop: function () { return '<span class="yv-toast" data-ywp="toast">存好了</span>'; },
    av: function () { return av('硯', 0) + av('白', 1); },
    badge: function () { return '<span class="yv-bw">' + av('舟', 2) + '<em class="yv-bd" data-ywp="badge">3</em></span>'; }
  };
  function dress(k, id) { return 'data-ywp-scope' + (id ? ' data-ywp-' + k + '="' + esc(id) + '"' : ''); }
  function dressAll(o) { return 'data-ywp-scope' + Object.keys(o || {}).filter(function (k) { return ONE[k]; }).map(function (k) { return ' data-ywp-' + k + '="' + esc(o[k]) + '"'; }).join(''); }

  // ---------- 元件預覽頁 ----------
  function row(n, i, last, nm, t, r) { return '<span class="yv-row" data-ywp="row" data-ywp-n="' + (i % 2) + '"' + (last ? ' data-ywp-end' : '') + ' data-go="parts:row">' + n + '<span class="yv-tx"><b>' + esc(nm) + '</b><small>' + esc(t) + '</small></span>' + r + '</span>'; }
  function mini(N) {
    N = N || []; var a = N[0] || { n: '沈硯', i: '硯' }, b = N[1] || { n: '江逾白', i: '白' };
    return '<span class="yv-page">' +
      '<span class="yv-top"><span class="yv-ttl"><b>小日常</b><small>今天想記點什麼</small></span><span class="yv-bw" data-go="parts:badge">' + av(a.i, 0) + '<em class="yv-bd" data-ywp="badge">2</em></span></span>' +
      '<span class="yv-inp" data-ywp="inp" data-go="parts:inp">' + svg(IC.find, 20) + '搜尋日記、聊過的話</span>' +
      '<span class="yv-seg" data-ywp="seg" data-go="parts:seg"><a class="on">今天</a><a>本週</a><a>全部</a></span>' +
      '<span class="yv-card" data-ywp="card" data-go="parts:card">' +
        row('<span data-go="parts:av">' + av(a.i, 0) + '</span>', 0, 0, a.n, '昨晚說的那首歌，存起來了', '<em class="yv-bd" data-ywp="badge" data-go="parts:badge">1</em>') +
        row('<span data-go="parts:av">' + av(b.i, 1) + '</span>', 1, 0, b.n, '提醒我早點睡', '<small class="yv-t">22:10</small>') +
        row('<span class="yv-ic">' + svg(IC.book, 20) + '</span>', 0, 1, '睡前提醒', '每天晚上十一點', '<span data-go="parts:sw">' + sw(1, 30) + '</span>') +
      '</span>' +
      '<span class="yv-card pad" data-ywp="card" data-go="parts:card"><b class="yv-h">今天的心情</b>' +
        '<span class="yv-line" data-go="parts:chip"><span class="yv-chip on" data-ywp="chip" aria-pressed="true">平靜</span><span class="yv-chip" data-ywp="chip">開心</span><span class="yv-chip" data-ywp="chip">想念</span><span class="yv-chip" data-ywp="chip">有點累</span></span>' +
        '<span class="yv-line mt" data-go="parts:range"><input class="yv-rg" type="range" tabindex="-1" data-ywp="range" value="64" style="--ywp-v:64%"></span>' +
        '<span class="yv-line mt" data-go="parts:range"><span class="yv-pg" data-ywp="prog"><i style="width:46%"></i></span></span>' +
        '<span class="yv-line mt b2" data-go="parts:btn"><span class="yv-btn" data-ywp="btn">記下來</span><span class="yv-btn gh" data-ywp="ghost">改天再說</span></span>' +
        '<span class="yv-line mt b3" data-go="parts:btn"><span class="yv-bs"><span class="yv-btn" data-ywp="btn" style="opacity:.42">存</span><small>還不能按</small></span><span class="yv-bs"><span class="yv-btn" data-ywp="btn" style="transform:scale(.94)">存</span><small>按下去</small></span><span class="yv-bs"><span class="yv-btn" data-ywp="btn"><i class="yv-spin"></i></span><small>處理中</small></span></span>' +
      '</span>' +
      '<span class="yv-toastw" data-go="parts:pop"><span class="yv-toast" data-ywp="toast">今天的日記存好了</span></span>' +
      '<span class="yv-tab" data-ywp="tab" data-go="parts:tab">' + [['home', '日常'], ['chat', '聊天'], ['book', '日記'], ['me', '我的']].map(function (x, i) { return '<a' + (i ? '' : ' class="on"') + '>' + svg(IC[x[0]], 22) + '<span>' + x[1] + '</span></a>'; }).join('') + '</span>' +
    '</span>';
  }

  // ---------- 「元件」的操作區 ----------
  function parts(host, o0) {
    var o = Object.assign({}, o0), openK = '', root = document.createElement('div'); root.className = 'yv'; host.appendChild(root);
    function setCard(s) {
      var on = X().same(s.p, o.value);
      return '<button type="button" class="yv-set" data-set="' + s.id + '" aria-pressed="' + on + '"><span class="yv-sp" ' + dressAll(s.p) + ' aria-hidden="true"><span class="yv-card in" data-ywp="card"><span class="yv-l1">' + av('硯', 0) + '<span class="yv-ln"><i></i><i></i></span>' + sw(1, 20) + '</span><span class="yv-l2"><span class="yv-btn" data-ywp="btn">好</span><span class="yv-chip" data-ywp="chip">標籤</span></span></span></span><b>' + s.n + '</b><small>' + s.d + '</small><i class="yv-ck" aria-hidden="true">' + svg(IC.ck, 12) + '</i></button>';
    }
    function partRow(p) {
      var v = (o.value || {})[p.k] || '', cur = p.opts.filter(function (x) { return x.id === v; })[0], op = openK === p.k;
      return '<div class="yv-part' + (op ? ' op' : '') + '" data-part="' + p.k + '"><button type="button" class="yv-ph" data-open="' + p.k + '" aria-expanded="' + op + '"><span class="yv-pn"><b>' + p.n + '</b><small>' + (cur ? cur.n : '原本') + '</small></span><span class="yv-pp" ' + dress(p.k, v) + ' aria-hidden="true">' + ONE[p.k]() + '</span><i class="yv-dn">' + svg(IC.dn, 16) + '</i></button>' +
        (op ? '<div class="yv-pb"><p>會換到' + p.where + '。</p><div class="yv-og" role="radiogroup" aria-label="' + p.n + '的款式">' + [{ id: '', n: '原本' }].concat(p.opts).map(function (x) {
          return '<button type="button" class="yv-o" role="radio" aria-checked="' + (x.id === v) + '" data-k="' + p.k + '" data-v="' + x.id + '"><span class="yv-os" ' + dress(p.k, x.id) + ' aria-hidden="true">' + ONE[p.k]() + '</span><b>' + x.n + '</b></button>'; }).join('') + '</div></div>' : '') + '</div>';
    }
    function draw() {
      var P = X(); if (!P) return;
      var act = document.activeElement, key = root.contains(act) ? ['set', 'open', 'v', 'a'].map(function (k) { return act.dataset[k] != null ? '[data-' + k + '="' + act.dataset[k] + '"]' + (k === 'v' ? '[data-k="' + act.dataset.k + '"]' : '') : ''; }).join('') : '';
      var any = Object.keys(P.clean(o.value)).length > 0;
      root.innerHTML = '<div class="yv-hd"><b>整套換</b><small>一次換好十二種零件，之後還能一樣一樣改</small></div><div class="yv-sets">' + P.SETS.map(setCard).join('') + '</div>' +
        '<div class="yv-hd"><b>一樣一樣換</b><small>現在：' + (any ? P.describe(o.value) : '餘溫原本') + '</small></div><div class="yv-list">' + P.PARTS.map(partRow).join('') + '</div>' +
        '<button type="button" class="gbtn yv-back" data-a="reset"' + (any ? '' : ' disabled') + '>全部換回原本的樣子</button>' +
        '<p class="yv-note">遊戲、3D 場景和聊天室裡面不會換；聊天室的樣子在「聊天」那一格改。</p>';
      if (key) { var f = root.querySelector(key); if (f) f.focus({ preventScroll: true }); }
    }
    root.addEventListener('click', function (e) {
      var b = e.target.closest('button'), P = X(); if (!b || !P) return;
      if (b.dataset.set) o.onPick(Object.assign({}, (P.SETS.filter(function (s) { return s.id === b.dataset.set; })[0] || { p: {} }).p));
      else if (b.dataset.open) { openK = openK === b.dataset.open ? '' : b.dataset.open; draw(); }
      else if (b.dataset.k) { var n = Object.assign({}, o.value); if (b.dataset.v) n[b.dataset.k] = b.dataset.v; else delete n[b.dataset.k]; o.onPick(n, b.dataset.k); }
      else if (b.dataset.a === 'reset') o.onPick({});
    });
    root.addEventListener('keydown', function (e) {
      var d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key], b = e.target.closest('.yv-o'); if (!d || !b) return;
      var all = [].slice.call(b.parentNode.children); e.preventDefault(); all[(all.indexOf(b) + d + all.length) % all.length].click();
      var on = root.querySelector('.yv-o[aria-checked="true"]'); if (on) on.focus();
    });
    draw();
    return {
      update: function (n) { if (X() && X().same(n.value, o.value)) return; Object.assign(o, n); draw(); },
      open: function (k) { openK = k; draw(); var el = root.querySelector('[data-part="' + k + '"]'); if (el) el.scrollIntoView({ block: 'start' }); },
      root: root
    };
  }

  // ---------- 聊天室戴的頭像框：跟聊天室「外觀」同一份設定，點了就換 ----------
  var LOOK = 'warmth.chat.look';
  function look() { try { var o = JSON.parse(localStorage.getItem(LOOK) || 'null'); return o && typeof o === 'object' ? o : {}; } catch (e) { return {}; } }
  function frameGet(who) { var d = (look().deco || {})[who || 'me']; return (d && d.f) || 'none'; }
  function frameSet(who, f) {
    var o = look(), dc = Object.assign({}, o.deco); who = who || 'me';
    dc[who] = Object.assign({ d: 'none', f: 'none' }, dc[who], { f: f }); o.deco = dc;
    try { localStorage.setItem(LOOK, JSON.stringify(o)); } catch (e) { return false; }
    try { window.dispatchEvent(new StorageEvent('storage', { key: LOOK, newValue: localStorage.getItem(LOOK), storageArea: localStorage })); } catch (e) { /* 舊瀏覽器：下次打開聊天室再換 */ }
    return true;
  }
  function frameCss(id) { var f = FRAMES.filter(function (x) { return x.k === id; })[0]; if (!f || f.k === 'none') return 'display:none'; return 'background:' + (f.bg || 'transparent') + ';border:' + (f.bd || '0') + ';box-shadow:' + (f.sh || 'none') + ';-webkit-mask:' + (f.m || 'none') + ';mask:' + (f.m || 'none'); }
  function frames(host, o) {
    host.innerHTML = '<div class="yv-fg" role="radiogroup" aria-label="頭像框">' + FRAMES.map(function (f) { return '<button type="button" class="yv-f" role="radio" data-f="' + f.k + '" aria-checked="' + (f.k === o.value) + '"><span class="yv-fa" aria-hidden="true"><i style="background:' + esc(o.av) + '">' + esc(o.mark) + '</i><u style="' + esc(frameCss(f.k)) + '"></u></span><b>' + (f.k === 'none' ? '不戴' : f.n) + '</b></button>'; }).join('') + '</div>';
    host.onclick = function (e) { var b = e.target.closest('[data-f]'); if (b) o.onPick(b.dataset.f); };
  }

  window.YWStudioView = { mini: mini, parts: parts, frames: frames, FRAMES: FRAMES, frameGet: frameGet, frameSet: frameSet, frameCss: frameCss, dressAll: dressAll };
})();
