/* 餘溫 WARMTH OS · 角色中心 · 角色盲盒（os/hub-blind.js；在 hub-views.js 之後載入，樣式在 hub-blind.css）
 * 取代 hub-views.js 原本的 V.blind：
 *   - 每天五張牌（神秘角色、今日人格、世界觀、新人作品、隱藏角色），抽到誰跟原本一樣由 E.blind 決定（同一天固定、不能重抽）。
 *     全部免費：不用虹幣、沒有付費次數。
 *   - 進來時五張牌從牌堆發出來；點一張：牌浮起來、抖一下、翻面，依稀有度放光（R 藍、SR 紫、SSR 金＋全畫面閃光）。
 *     稀有度只是好看：隱藏角色一定是 SSR、世界觀是 SR，其他依當天和角色算出來（同一天固定）。
 *   - 翻開的牌用手指／滑鼠移動會傾斜，鐳射膜跟著光走；「全部翻開」一張一張翻。
 *   - 十種卡面風格（星夜、櫻吹雪、黑金典藏、幻彩鐳射、冰晶、秘典塔羅、賽博霓虹、手帳水彩、水墨、極光），
 *     整個盲盒區（背景、牌背、牌面、按鈕）一起換，存在這台裝置的 localStorage「warmth.hub.bxstyle」。
 * 打開了哪幾張存在 warmth.hub.blind（跟原本同一個鍵、同一個格式：{ day, open:{k:1}, unlock }）。
 * 角色的名字、簡介、標籤可能是社群上傳的：一律 esc() 之後才放進畫面。
 */
(function () {
  'use strict';
  var H = window.YWHub; if (!H || !H.views) return;
  var S = H.S, D = H.D, E = H.E, esc = H.esc, ls = H.ls, lsSet = H.lsSet, K = H.K, clip = H.clip, toast = H.toast, img = H.img;
  var REDUCE = !!H.REDUCE;
  var SKEY = 'warmth.hub.bxstyle';

  var SLOTS = [['mystery', '神秘角色', '完全隨機的一位'], ['persona', '今日人格', '今天的性格關鍵字'], ['world', '世界觀', '帶你去一個世界'], ['newbie', '新人作品', '社群新作者的角色'], ['hidden', '隱藏角色', '找到線索才翻得開']];

  // 十種卡面風格：id、名字、一句話、牌背中間的圖案（24×24 的線條圖）
  var STYLES = [
    { id: 'star', n: '星夜', s: '深藍星圖・燙金', em: 'M12 2.5l1.9 6.1 6.1-1.9-4.2 4.8 4.2 4.8-6.1-1.9L12 20.5l-1.9-6.1-6.1 1.9 4.2-4.8L4 6.7l6.1 1.9z' },
    { id: 'sakura', n: '櫻吹雪', s: '粉櫻・花瓣', em: 'M12 12c-1.2-2.6-1-5.4 0-7.5 1 2.1 1.2 4.9 0 7.5zM12 12c2.5-1.4 5.3-1.4 7.5-.6-1.8 1.5-4.6 2.1-7.5.6zM12 12c2.2 1.8 3.2 4.4 3.3 6.7-2-1-3.6-3.5-3.3-6.7zM12 12c-.3 3.2-1.9 5.7-3.3 6.7.1-2.3 1.1-4.9 3.3-6.7zM12 12c-2.9 1.5-5.7.9-7.5-.6 2.2-.8 5-.8 7.5.6zM12 10.6a1.4 1.4 0 1 0 0 2.8 1.4 1.4 0 0 0 0-2.8z' },
    { id: 'gold', n: '黑金典藏', s: '黑漆・金線', em: 'M12 3l7 9-7 9-7-9zM12 7l3.9 5L12 17l-3.9-5zM3 12h2M19 12h2M12 1v2M12 21v2' },
    { id: 'holo', n: '幻彩鐳射', s: '彩虹偏光', em: 'M12 3.5l8.5 15h-17zM12 3.5v15M3.5 18.5L12 12l8.5 6.5' },
    { id: 'crystal', n: '冰晶', s: '霧面玻璃・冰藍', em: 'M12 2.5v19M3.8 7.2l16.4 9.6M3.8 16.8l16.4-9.6M12 6l-2-2M12 6l2-2M12 18l-2 2M12 18l2 2M6.5 8.7L5.6 6M17.5 15.3l.9 2.7M6.5 15.3L5.6 18M17.5 8.7l.9-2.7' },
    { id: 'tarot', n: '秘典塔羅', s: '紫夜・日月', em: 'M12 4.5a7.5 7.5 0 1 0 0 15 7.5 7.5 0 0 0 0-15zM2 12c2.8-3.6 6.2-5.4 10-5.4s7.2 1.8 10 5.4c-2.8 3.6-6.2 5.4-10 5.4S4.8 15.6 2 12zM12 9.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z' },
    { id: 'neon', n: '賽博霓虹', s: '黑底・霓虹格線', em: 'M13.5 2.5L5 13.5h6l-1.5 8 9-11.5h-6z' },
    { id: 'paper', n: '手帳水彩', s: '米白紙・紙膠帶', em: 'M12 20s-7.5-4.6-7.5-10.3A4.2 4.2 0 0 1 12 7.2a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z' },
    { id: 'ink', n: '水墨', s: '宣紙・朱印', em: 'M5 5h14v14H5zM8.5 9h7M8.5 12h7M8.5 15h7M12 7.5v9' },
    { id: 'aurora', n: '極光', s: '流動的光帶', em: 'M15.5 3.5a8.5 8.5 0 1 0 5 13.6A7 7 0 0 1 15.5 3.5z' }
  ];
  var STY_BY = {}; STYLES.forEach(function (x) { STY_BY[x.id] = x; });
  var RAR = { R: { n: 'R', t: '稀有', st: 2 }, SR: { n: 'SR', t: '超稀有', st: 3 }, SSR: { n: 'SSR', t: '傳說', st: 4 } };

  function style() { var v = ''; try { v = localStorage.getItem(SKEY) || ''; } catch (e) { v = ''; } return STY_BY[v] ? v : 'star'; }
  function setStyle(v) { try { localStorage.setItem(SKEY, v); } catch (e) { /* 存不了就只換這一次 */ } }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  function rarity(k, c, day) {
    if (k === 'hidden') return 'SSR';
    if (k === 'world') return 'SR';
    var h = hash(day + '|' + k + '|' + (c && c.id)) % 100;
    if (k === 'mystery') return h < 8 ? 'SSR' : h < 35 ? 'SR' : 'R';
    return h < 22 ? 'SR' : 'R';
  }
  function emb(sty) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + STY_BY[sty].em + '"/></svg>'; }
  function today() {
    var st = ls(K.blind, {}), day = E.dayKey();
    if (st.day !== day) { st = { day: day, open: {} }; lsSet(K.blind, st); }
    st.open = st.open || {};
    return st;
  }

  // 每一張牌要的東西
  function slotsNow() {
    var b = E.blind(S.list, Date.now()), st = today(), day = st.day;
    return SLOTS.map(function (sl) {
      var k = sl[0], it = b[k], c = it && (it.c || it), lock = k === 'hidden' && !!c && !st.unlock;
      var hint = !c ? (k === 'newbie' ? '社群還沒有新作品' : '今天沒有') :
        k === 'persona' ? '今天的關鍵字：' + (c.allTags[0] || '神秘') :
        k === 'world' ? '目的地：' + ((D.WORLD_BY[c.worlds[0]] || {}).zh || '未知') :
        k === 'hidden' ? (lock ? '線索：同時搜尋「' + it.key.join('」和「') + '」' : '線索解開了') : sl[2];
      return { k: k, n: sl[1], c: c || null, lock: lock, open: !!(c && st.open[k] && !lock), rar: c ? rarity(k, c, day) : 'R', hint: hint };
    });
  }

  function stars(n) { var s = ''; for (var i = 0; i < n; i++) s += '★'; return s; }
  function cardHtml(x, i, sty) {
    var c = x.c, R = RAR[x.rar];
    var cls = 'bx-card r-' + x.rar + (x.open ? ' open' : '') + (x.lock ? ' lock' : '') + (c ? '' : ' empty');
    var back = '<button type="button" class="bx-back" data-a="bx-flip" data-v="' + x.k + '"' + (c && !x.lock ? '' : ' aria-disabled="true"') +
      ' aria-label="' + esc(x.n) + (x.lock ? '（還沒解鎖）' : c ? '，點一下翻開' : '（' + esc(x.hint) + '）') + '"' + (x.open ? ' tabindex="-1"' : '') + '>' +
      '<span class="bx-pat" aria-hidden="true"></span><span class="bx-frame" aria-hidden="true"></span>' +
      '<span class="bx-emb">' + (x.lock ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 10.5h11v9h-11zM8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>' : emb(sty)) + '</span>' +
      '<b class="bx-sn">' + esc(x.n) + '</b><small class="bx-hint">' + esc(x.hint) + '</small>' +
      '<span class="bx-no" aria-hidden="true">No.' + String(i + 1).padStart(2, '0') + '</span><span class="bx-glint" aria-hidden="true"></span></button>';
    var face = '';
    if (c) {
      var tags = (c.allTags || []).slice(0, 3).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('');
      face = '<div class="bx-face"' + (x.open ? '' : ' aria-hidden="true"') + '>' +
        '<div class="bx-art">' + img(c) + '</div>' +
        '<span class="bx-rar" aria-label="' + R.t + '"><b>' + R.n + '</b><i aria-hidden="true">' + stars(R.st) + '</i></span>' +
        '<span class="bx-kind">' + esc(x.n) + '</span>' +
        '<div class="bx-info"><b class="bx-name">' + esc(c.name) + '</b>' + (c.occupation || c.workName ? '<small>' + esc(clip(c.occupation || c.workName, 16)) + '</small>' : '') +
          '<p>' + esc(clip(c.tagline || c.persona || '', 34)) + '</p>' + (tags ? '<div class="bx-tags">' + tags + '</div>' : '') + '</div>' +
        '<span class="bx-foil" aria-hidden="true"></span><span class="bx-shine" aria-hidden="true"></span><span class="bx-rim" aria-hidden="true"></span></div>';
    }
    var acts = c ? '<div class="bx-acts"' + (x.open ? '' : ' hidden') + '><button type="button" class="bx-b pri" data-a="enter" data-id="' + esc(c.id) + '">' + (c.added ? '進入角色' : '認識 TA') + '</button><button type="button" class="bx-b" data-a="open" data-id="' + esc(c.id) + '">看資料</button></div>' : '';
    return '<div class="bx-slot" style="--i:' + i + '">' +
      '<div class="' + cls + '" data-k="' + x.k + '" data-r="' + x.rar + '"><div class="bx-tilt"><div class="bx-in">' + back + face + '</div></div><span class="bx-fx" aria-hidden="true"></span></div>' + acts + '</div>';
  }
  function countText(L) {
    var all = L.filter(function (x) { return x.c && !x.lock; }).length, on = L.filter(function (x) { return x.open; }).length;
    return { t: '今天翻開 ' + on + ' / ' + all, left: all - on };
  }
  function skinsHtml(sty) {
    return '<div class="bx-skins" role="radiogroup" aria-label="卡面風格">' + STYLES.map(function (x) {
      return '<button type="button" role="radio" class="bx-sk" data-a="bx-style" data-v="' + x.id + '" aria-checked="' + (x.id === sty) + '" aria-label="卡面風格：' + x.n + '・' + x.s + '">' +
        '<span class="bx-mini" data-sk="' + x.id + '"><span class="bx-pat"></span><span class="bx-emb">' + emb(x.id) + '</span></span><b>' + x.n + '</b></button>';
    }).join('') + '</div>';
  }

  var lastView = null, dealt = false;
  H.views.blind = function () {
    var sty = style();
    var h = '<section class="hb-hero bx-hero"><div class="kick">BLIND BOX</div><h1>角色盲盒</h1><p>每天五張牌，全部免費，不用虹幣、沒有付費次數。翻開的牌隨時可以再看，明天換一批。</p></section>';
    if (H.loading()) return h + H.loader('洗牌中…');
    var L = slotsNow(), ct = countText(L), deal = lastView !== 'blind' && !dealt;
    dealt = true;
    h += '<div class="bx-stage" data-sk="' + sty + '">' +
      '<div class="bx-head"><span class="bx-ttl">卡面風格<small>' + esc(STY_BY[sty].n + '・' + STY_BY[sty].s) + '</small></span></div>' + skinsHtml(sty) +
      '<div class="bx-bar"><span class="bx-count" aria-live="polite">' + ct.t + '</span><button type="button" class="bx-b pri bx-all" data-a="bx-all"' + (ct.left ? '' : ' disabled') + '>全部翻開</button></div>' +
      '<div class="bx-hand' + (deal && !REDUCE ? ' deal' : '') + '">' + L.map(function (x, i) { return cardHtml(x, i, sty); }).join('') + '</div>' +
      '<div class="bx-flash" aria-hidden="true"></div></div>' +
      '<p class="hb-note">稀有度只是卡面效果，每位角色都一樣能認識。隱藏角色的線索是兩個性格標籤：在搜尋欄或篩選裡同時選它們就會解鎖。</p>';
    return h;
  };
  // 離開盲盒再回來才重新發牌（換風格、收藏之類的重畫不發）
  var prevAfter = H.afterRender;
  H.afterRender = function () {
    if (prevAfter) prevAfter.apply(this, arguments);
    var cur = S.view || S.tab;
    if (cur !== 'blind') dealt = false;
    lastView = cur;
  };

  // ---------- 翻牌 ----------
  function stageOf(el) { return el && el.closest ? el.closest('.bx-stage') : null; }
  function refreshCount(stage) {
    if (!stage) return;
    var L = slotsNow(), ct = countText(L);
    var c = stage.querySelector('.bx-count'); if (c) c.textContent = ct.t;
    var a = stage.querySelector('.bx-all'); if (a) a.disabled = !ct.left;
  }
  function burst(card, rar) {
    var fx = card.querySelector('.bx-fx'); if (!fx || REDUCE) return;
    var n = rar === 'SSR' ? 26 : rar === 'SR' ? 18 : 12, h = '<i class="ray"></i>';
    for (var i = 0; i < n; i++) {
      var a = Math.round(i * 360 / n + Math.random() * 14), d = Math.round(70 + Math.random() * (rar === 'SSR' ? 110 : 70)), s = (3 + Math.random() * 4).toFixed(1);
      h += '<i class="pt" style="--a:' + a + 'deg;--d:' + d + 'px;--s:' + s + 'px;--t:' + (0.55 + Math.random() * 0.5).toFixed(2) + 's"></i>';
    }
    fx.innerHTML = h; fx.classList.remove('go'); void fx.offsetWidth; fx.classList.add('go');
    setTimeout(function () { fx.classList.remove('go'); fx.innerHTML = ''; }, 1500);
  }
  function flip(card, quick) {
    if (!card || card.classList.contains('open') || card.classList.contains('busy')) return false;
    var k = card.getAttribute('data-k'), rar = card.getAttribute('data-r') || 'R';
    if (card.classList.contains('empty')) { toast(k === 'newbie' ? '社群還沒有新作品，明天再來看看' : '今天這一格沒有角色'); return false; }
    if (card.classList.contains('lock')) {
      card.classList.remove('nope'); void card.offsetWidth; card.classList.add('nope');
      toast('先找到線索：同時搜尋提示裡的兩個性格'); return false;
    }
    var st = today(); st.open[k] = 1; lsSet(K.blind, st);
    var stage = stageOf(card), slot = card.parentNode, wait = REDUCE ? 0 : quick ? 260 : 560;
    card.classList.add('busy', 'charge');
    setTimeout(function () {
      card.classList.remove('charge'); card.classList.add('open');
      var face = card.querySelector('.bx-face'); if (face) face.removeAttribute('aria-hidden');
      var bk = card.querySelector('.bx-back'); if (bk) bk.setAttribute('tabindex', '-1');
      burst(card, rar);
      if (rar === 'SSR' && stage && !REDUCE) { var f = stage.querySelector('.bx-flash'); if (f) { f.classList.remove('go'); void f.offsetWidth; f.classList.add('go'); } }
    }, wait);
    setTimeout(function () {
      card.classList.remove('busy');
      var acts = slot && slot.querySelector('.bx-acts'); if (acts) acts.hidden = false;
      refreshCount(stage);
      H.paintUp();
    }, wait + (REDUCE ? 60 : 820));
    return true;
  }
  function flipAll(stage) {
    var L = Array.prototype.slice.call(stage.querySelectorAll('.bx-card:not(.open):not(.lock):not(.empty)'));
    L.forEach(function (c, i) { setTimeout(function () { flip(c, true); }, i * (REDUCE ? 40 : 420)); });
    if (!L.length) toast('今天能翻的都翻開了');
  }

  var prevClick = H.click;
  H.click = function (a, b, e) {
    if (a === 'bx-flip') { flip(b.closest('.bx-card')); return; }
    if (a === 'bx-all') { var sg = stageOf(b); if (sg) flipAll(sg); return; }
    if (a === 'bx-style') {
      var v = b.getAttribute('data-v'); if (!STY_BY[v]) return;
      setStyle(v);
      var sg2 = stageOf(b); if (!sg2) { H.render(); return; }
      sg2.setAttribute('data-sk', v);
      Array.prototype.forEach.call(sg2.querySelectorAll('.bx-sk'), function (x) { x.setAttribute('aria-checked', String(x.getAttribute('data-v') === v)); });
      Array.prototype.forEach.call(sg2.querySelectorAll('.bx-card:not(.lock) .bx-back .bx-emb'), function (x) { x.innerHTML = emb(v); });
      var ttl = sg2.querySelector('.bx-ttl small'); if (ttl) ttl.textContent = STY_BY[v].n + '・' + STY_BY[v].s;
      sg2.classList.remove('swap'); void sg2.offsetWidth; sg2.classList.add('swap');
      return;
    }
    if (prevClick) return prevClick.apply(this, arguments);
  };

  // ---------- 翻開的牌跟著手指傾斜、鐳射膜跟著光走 ----------
  if (!REDUCE) {
    var tiltCard = null;
    var move = function (e) {
      var card = e.target && e.target.closest ? e.target.closest('.bx-card.open') : null;
      if (tiltCard && tiltCard !== card) reset(tiltCard);
      if (!card || card.classList.contains('busy')) { tiltCard = null; return; }
      tiltCard = card;
      var r = card.getBoundingClientRect(); if (!r.width) return;
      var x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
      card.style.setProperty('--rx', ((0.5 - y) * 18).toFixed(2) + 'deg');
      card.style.setProperty('--ry', ((x - 0.5) * 22).toFixed(2) + 'deg');
      card.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
      card.style.setProperty('--my', (y * 100).toFixed(1) + '%');
      card.classList.add('tilt');
    };
    var reset = function (card) { card.classList.remove('tilt'); ['--rx', '--ry', '--mx', '--my'].forEach(function (p) { card.style.removeProperty(p); }); };
    document.addEventListener('pointermove', move, { passive: true });
    document.addEventListener('pointerdown', move, { passive: true });
    var end = function () { if (tiltCard) { reset(tiltCard); tiltCard = null; } };
    document.addEventListener('pointerleave', end, { passive: true });
    document.addEventListener('pointercancel', end, { passive: true });
    document.addEventListener('pointerup', function (e) { if (e.pointerType !== 'mouse') end(); }, { passive: true });
  }

  H.blindStyles = STYLES.map(function (x) { return x.id; });
  if (S.view === 'blind' || S.tab === 'blind') H.render();
})();
