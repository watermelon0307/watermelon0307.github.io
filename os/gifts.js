/* 禮物商城（os/Gifts.html 的邏輯）
   資料：GET /api/life/mall（商品、分類、餘額、自訂的上限）、GET /api/life/gift-live（五檔心意禮物）、GET /api/life/inventory（我的物品）、GET /api/characters。
   買或送：POST /api/life/mall/buy、/api/life/gift-live，都帶 opId：同一張確認單不管按幾次、斷線重送，後端只扣一次、只送一份。
   錢是餘溫錢包的模擬資產（元），和虹幣無關。心意禮物的底板與動畫在 yw-gifts-live.js，聊天與通話用的是同一個。 */
(function () {
  'use strict';
  var W = window.WOS || null, $ = function (id) { return document.getElementById(id); }, main = $('gf-main');
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  var toast = function (m) { if (W && W.toast) W.toast(m); };
  var api = function (p, body) { return W && W.live ? W.api(p, body ? { body: body } : undefined) : Promise.reject(new Error('要從餘溫主畫面打開才能用')); };
  var ls = function (k, v) { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { /* 略過 */ } return null; };
  var fmt = function (n) { return (Math.round((+n || 0) * 10) / 10).toLocaleString('en-US'); };
  var safeImg = function (u) { return typeof u === 'string' && /^(https?:|data:image\/|blob:|\/|\.\/)/i.test(u.trim()) ? u.trim() : ''; };
  var svg = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; };
  var night = function () { return document.documentElement.classList.contains('wk-night') || document.documentElement.classList.contains('wos-dskin'); };
  var ME = 'me', OWN = '自己做一個', TO = 'warmth.gifts.to';
  var S = { tab: /#bag/.test(location.hash) ? 'bag' : 'shop', cat: '全部', to: '', mall: null, live: null, chars: [], bag: null, bagF: 'all', err: '', own: { name: '', desc: '', price: '', image: '' } };
  var G = null, sheet = null;

  // ---------- 商品圖示：線稿，照商品名字挑，挑不到用分類的 ----------
  var IC = {
    knit: 'M8.5 4 4 7l2 4 1.5-1v10h9V10l1.5 1 2-4-4.5-3c-.6 1.6-1.8 2.4-3.5 2.4S9.1 5.6 8.5 4z', scarf: 'M7 4h10v7c0 2-10 2-10 0zM8.5 12.4V20M11 12.8V20M8.5 20h2.5M15 12v4', hat: 'M4.5 15c0-5 3-8 7.5-8s7.5 3 7.5 8c-4 2-11 2-15 0zM12 7V5', sock: 'M9 4h6v8l3.6 3.4a2.8 2.8 0 0 1-3.8 4.1L9 14.6zM9 7.4h6', bag: 'M5.5 9h13l1 11h-15zM8.5 9V7.5a3.5 3.5 0 0 1 7 0V9',
    ring: 'M12 20.5a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM9.6 4h4.8L16 6l-4 3-4-3z', watch: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM9.4 7.6 10 3.5h4l.6 4.1M9.4 16.4l.6 4.1h4l.6-4.1M12 9.6V12l1.6 1', shoe: 'M4 9.5c2 1.2 4 1.2 5.6-.8L15 13c2.6.6 5 1.2 5 4.5H4z',
    chair: 'M7 4.5h10v8H7zM5.5 12.5h13v3.4h-13zM7 16v4M17 16v4', lamp: 'M8.5 4.5h7l3 7h-13zM12 11.5V19M8 19.5h8', plant: 'M8 14.5h8l-1 6H9zM12 14.5V9M12 10C12 6.6 9.6 4.6 6 4.6 6 8 8.4 10 12 10zM12 8.4c0-2.6 2-4.4 5.4-4.4 0 3-2 4.4-5.4 4.4', shelf: 'M4.5 4v16M19.5 4v16M4.5 9.5h15M4.5 15.5h15M7.5 6v3.5M10 5v4.500M14 12v3.500M16.500 11.500v4', rug: 'M5 6.500h14v11H5zM8 9.500h8v5H8zM3.500 6.500v11M20.500 6.500v11', disc: 'M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM12 14.200a2.200 2.200 0 1 0 0-4.400 2.200 2.200 0 0 0 0 4.400zM12 6.500a5.500 5.500 0 0 1 5.500 5.500',
    cup: 'M5.500 8.500h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16.500 10h1.500a2.500 2.500 0 0 1 0 5h-1.800M9 5.500V4M12.500 5.500V4', frame: 'M5 4.500h14v15H5zM8 7.500h8v9H8zM8.300 15l2.400-3 1.800 2 1.200-1.400 2 2.400', bell: 'M7 10a5 5 0 0 1 10 0zM12 5V3.500M12 10v4.500M10 14.500h4v5h-4z', moon: 'M18.500 14.500A7.500 7.500 0 0 1 9.500 5.500a7.500 7.500 0 1 0 9 9z',
    card: 'M4 6.500h16v11H4zM4.500 7l7.500 6 7.500-6', flower: 'M12 20.5V12M8 5.200c1.500.4 2.700 1.200 4 3 1.300-1.800 2.500-2.600 4-3 .7 4.200-.8 6.800-4 6.800S7.300 9.400 8 5.200zM12 18.500c-2.900 0-4.500-1.300-5-3.800 2.900 0 4.700 1.300 5 3.800zM12 16.800c.3-2.300 1.900-3.400 4.600-3.400-.3 2.300-1.900 3.400-4.600 3.400', box: 'M4.500 11h15v9h-15zM3.500 7.500h17V11h-17zM12 7.500V20M12 7.500C9.600 7.500 7.400 6.600 7.400 4.900 7.400 3.700 8.300 3 9.300 3 11 3 12 5.200 12 7.500zM12 7.500c2.400 0 4.600-.9 4.600-2.600 0-1.200-.9-1.900-1.900-1.900C13 3 12 5.200 12 7.500z', candle: 'M8 11h8v9H8zM12 11V9M12 9c-1.800-1.200-1.500-3 0-5 1.500 2 1.800 3.800 0 5z', pen: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3', camera: 'M4 8.200h3.200L8.800 6h6.400l1.600 2.200H20v10.300H4zM12 16.300a3.300 3.300 0 1 0 0-6.600 3.300 3.300 0 0 0 0 6.600z', book: 'M5 5.500c3-1 5-.6 7 1 2-1.600 4-2 7-1v13c-3-1-5-.6-7 1-2-1.600-4-2-7-1zM12 6.500v13', puzzle: 'M5 8h4.200c-1-3 3.600-3 2.600 0H16v4.200c3-1 3 3.600 0 2.600V19H5zM5 12', umbrella: 'M3.500 12.500a8.500 8.500 0 0 1 17 0zM12 4V2.800M12 12.500v5.700a2 2 0 0 0 4 0', key: 'M8 16.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM11 11.500 19 6M16 8l2 2.600', music: 'M9 18V6.500l9-2V16M9 18a2.300 2.300 0 1 1-4.600 0A2.300 2.300 0 0 1 9 18zM18 16a2.300 2.300 0 1 1-4.600 0 2.300 2.300 0 0 1 4.600 0z',
    paw: 'M12 12.500c-2.600 0-4.500 2-4.500 4.300 0 3 3 1.700 4.500 1.700s4.500 1.300 4.500-1.700c0-2.300-1.900-4.300-4.500-4.300zM6 11.500a1.300 1.600 0 1 0 0-3.200 1.300 1.600 0 0 0 0 3.200zM18 11.500a1.300 1.600 0 1 0 0-3.200 1.300 1.600 0 0 0 0 3.200zM9.600 8.600a1.400 1.700 0 1 0 0-3.400 1.400 1.700 0 0 0 0 3.400zM14.400 8.600a1.400 1.700 0 1 0 0-3.400 1.400 1.700 0 0 0 0 3.400z', fish: 'M4 12c3-5 9-5.500 13-1.500L20.500 8v8L17 13.500C13 17.500 7 17 4 12zM8 11.300h.01', phones: 'M5 15v-2.500a7 7 0 0 1 14 0V15M5 14h2.500v5H6a1 1 0 0 1-1-1zM19 14h-2.500v5H18a1 1 0 0 0 1-1z', speaker: 'M7 3.500h10v17H7zM12 17.500a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM12 7.500h.01', device: 'M6 4h12v16H6zM9 8h6M9 11h6M9 14h3.500', clock: 'M12 20a7.500 7.500 0 1 0 0-15 7.500 7.500 0 0 0 0 15zM12 8.500v4l2.500 1.500M5 4 3.500 5.500M19 4l1.500 1.500', board: 'M3.500 7.500h17v9h-17zM6.500 10.500h.01M9.500 10.500h.01M12.500 10.500h.01M15.500 10.500h.01M8.500 13.500h7', game: 'M7 8.500h10a4 4 0 0 1 0 8c-1.500 0-2-1.500-3-1.500h-4c-1 0-1.500 1.500-3 1.500a4 4 0 0 1 0-8zM8 11v2.500M6.700 12.200h2.600M16 12h.01', drop: 'M12 4c3 4 5 6.500 5 9.500a5 5 0 0 1-10 0C7 10.500 9 8 12 4z', spark: 'M12 4l1.700 5.300L19 11l-5.300 1.700L12 18l-1.700-5.300L5 11l5.300-1.700z'
  };
  var MAP = [[/圍巾/, 'scarf'], [/帽/, 'hat'], [/襪/, 'sock'], [/包$|托特/, 'bag'], [/戒|手鍊/, 'ring'], [/手錶|手環/, 'watch'], [/拖鞋/, 'shoe'], [/椅|沙發|小窩/, 'chair'], [/鬧鐘/, 'clock'], [/檯燈|補光/, 'lamp'], [/盆栽/, 'plant'], [/書架/, 'shelf'], [/地毯|抓板/, 'rug'], [/唱片/, 'disc'], [/咖啡|保溫杯|茶/, 'cup'], [/相框|掛畫|拼圖/, 'frame'], [/風鈴/, 'bell'], [/星空/, 'moon'], [/卡片/, 'card'], [/花束/, 'flower'], [/蠟燭/, 'candle'], [/筆$/, 'pen'], [/相機/, 'camera'], [/詩集|手帳|閱讀器/, 'book'], [/雨傘/, 'umbrella'], [/鑰匙|牽繩/, 'key'], [/音樂盒/, 'music'], [/魚缸|罐頭/, 'fish'], [/耳機/, 'phones'], [/音箱/, 'speaker'], [/鍵盤/, 'board'], [/遊戲/, 'game'], [/加濕|飲水/, 'drop'], [/電源|眼罩/, 'device']];
  var CAT = { 服飾: ['knit', 345], 家具: ['chair', 32], 禮物: ['box', 8], 寵物用品: ['paw', 145], 電子: ['device', 215], 自訂: ['spark', 268], 心意禮物: ['box', 20] };
  function icon(name, cat) { var hit = MAP.filter(function (m) { return m[0].test(name); })[0], c = CAT[cat] || CAT.禮物; return '<span class="gf-ic" style="--h:' + c[1] + '">' + svg(IC[hit ? hit[1] : c[0]]) + '</span>'; }

  function who(id) { return S.chars.filter(function (c) { return c.id === id; })[0] || null; }
  function toName(id) { return id === ME ? '自己' : (who(id) || {}).name || 'TA'; }
  function avatar(c) { var a = Array.from(String(c.name || 'T')), u = safeImg(c.avatar); return '<span class="gf-av" aria-hidden="true">' + esc(a[a.length - 1] || 'T') + (u ? '<img loading="lazy" decoding="async" alt="" src="' + esc(u) + '">' : '') + '</span>'; }
  function price(n) { return n > 0 ? fmt(n) + ' 元' : '免費'; }

  // ---------- 畫面 ----------
  function balance() { var b = $('gf-bal'); if (!S.mall) { b.hidden = true; return; } b.hidden = false; b.innerHTML = svg('M4 7.500h14.500A1.500 1.500 0 0 1 20 9v9.500H5.500A1.500 1.500 0 0 1 4 17zM4 7.500 15.500 4v3.500M16 13.500h.01') + fmt(S.mall.balance) + ' 元'; b.setAttribute('aria-label', '餘額 ' + fmt(S.mall.balance) + ' 元，打開餘溫錢包'); }
  function msg(ic, t, btn) { return '<div class="gf-msg wk-card" role="status">' + svg(ic) + '<p>' + t + '</p>' + (btn || '') + '</div>'; }
  function toRow() {
    var l = [{ id: ME, name: '自己' }].concat(S.chars);
    return '<div class="gf-to" role="radiogroup" aria-label="送給誰">' + S.chars.concat([l[0]]).map(function (c) { return '<button type="button" class="gf-who" role="radio" data-to="' + esc(c.id) + '" aria-checked="' + (S.to === c.id) + '">' + avatar(c) + '<span>' + esc(c.name) + '</span></button>'; }).join('') + '</div>';
  }
  function draw() {
    document.querySelectorAll('.gf-tabs [data-tab]').forEach(function (b) { b.setAttribute('aria-selected', String(b.dataset.tab === S.tab)); });
    main.setAttribute('aria-labelledby', 'gf-t-' + S.tab); balance();
    if (S.tab === 'bag') return drawBag();
    if (S.err) { main.innerHTML = msg('M12 7v6M12 16.500h.01M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z', esc(S.err), '<button type="button" class="wk-btn-ghost" data-a="reload">再試一次</button>'); return; }
    if (!S.mall) { main.innerHTML = msg(IC.box, '讀取中…'); return; }
    var h = toRow();
    if (S.live) h += '<div class="gf-h"><h2>心意禮物</h2><p>聊天和通話裡也能送</p></div><div class="gf-live">' + S.live.items.map(function (g) {
      return '<button type="button" class="gf-lv" data-live="' + esc(g.id) + '"' + (G ? ' style="background-image:url(' + G.still(g.id, 316, 500) + ')!important"' : '') + '><span><b>' + esc(g.name) + '</b><small>' + price(g.price) + '</small></span></button>'; }).join('') + '</div>';
    h += '<div class="gf-h"><h2>' + (S.to === ME ? '買給自己' : '挑一樣送 ' + esc(toName(S.to))) + '</h2></div><div class="gf-chips" role="group" aria-label="分類">' + ['全部'].concat(S.mall.categories, [OWN]).map(function (c) { return '<button type="button" class="gf-chip" data-cat="' + esc(c) + '" aria-pressed="' + (S.cat === c) + '">' + esc(c) + '</button>'; }).join('') + '</div><div id="gf-list">' + listHTML() + '</div>';
    var y = $('gf-scroll').scrollTop; main.innerHTML = h; $('gf-scroll').scrollTop = y; arts();
  }
  function arts() { if (!G) return; main.querySelectorAll('.gf-lv').forEach(function (b) { b.style.setProperty('background-image', 'url(' + G.still(b.dataset.live, 316, 500) + ')', 'important'); }); }
  function listHTML() {
    if (S.cat === OWN) {
      var c = S.mall.custom, o = S.own;
      return '<div class="gf-own wk-card"><p>商城裡沒有的，自己寫一個。TA 會看到名字、描述和照片。</p>' +
        '<label class="gf-f">名稱<input class="wk-input" data-own="name" maxlength="' + c.nameMax + '" value="' + esc(o.name) + '" placeholder="例如：巷口那家的肉桂捲"></label>' +
        '<label class="gf-f">描述<textarea class="wk-input gf-area" data-own="desc" maxlength="' + c.descMax + '" placeholder="可以不寫">' + esc(o.desc) + '</textarea></label>' +
        '<label class="gf-f">價格（最多 ' + fmt(c.maxPrice) + ' 元）<input class="wk-input" data-own="price" type="number" inputmode="decimal" min="1" max="' + c.maxPrice + '" value="' + esc(o.price) + '" placeholder="元"></label>' +
        '<div class="gf-pic">' + (o.image ? '<img alt="禮物照片" src="' + esc(o.image) + '">' : '') + '<button type="button" class="wk-btn-ghost" data-a="' + (o.image ? 'picoff' : 'pic') + '">' + (o.image ? '拿掉照片' : '放一張照片') + '</button><input type="file" accept="image/*" id="gf-file" hidden></div>' +
        '<button type="button" class="wk-btn" data-a="own">下一步</button></div>';
    }
    var l = S.mall.items.filter(function (x) { return S.cat === '全部' || x.category === S.cat; });
    return l.length ? '<div class="gf-grid">' + l.map(function (x) { return '<button type="button" class="gf-it" data-item="' + esc(x.id) + '">' + icon(x.name, x.category) + '<b>' + esc(x.name) + '</b><small>' + esc(x.desc) + '</small><em>' + price(x.price) + (x.big ? '<i>貴重</i>' : '') + '</em></button>'; }).join('') + '</div>' : msg(IC.box, '這個分類還沒有商品');
  }
  function kind(x) { return x.from !== 'user' ? 'got' : x.to === 'user' ? 'mine' : 'sent'; }
  function when(t) { var d = new Date(t), n = new Date(); return (d.getFullYear() === n.getFullYear() ? '' : d.getFullYear() + ' 年 ') + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function drawBag() {
    if (S.bagErr) { main.innerHTML = msg('M12 7v6M12 16.500h.01M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17z', '讀不到你的物品', '<button type="button" class="wk-btn-ghost" data-a="bag">再試一次</button>'); return; }
    if (!S.bag) { main.innerHTML = msg(IC.box, '讀取中…'); loadBag(); return; }
    var F = [['all', '全部'], ['got', 'TA 送的'], ['sent', '我送出的'], ['mine', '自己買的']], l = S.bag.filter(function (x) { return S.bagF === 'all' || kind(x) === S.bagF; });
    main.innerHTML = '<div class="gf-chips" role="group" aria-label="篩選">' + F.map(function (f) { return '<button type="button" class="gf-chip" data-f="' + f[0] + '" aria-pressed="' + (S.bagF === f[0]) + '">' + f[1] + '</button>'; }).join('') + '</div>' +
      (l.length ? '<ul class="gf-bag wk-card">' + l.map(function (x) {
        var k = kind(x), live = x.live && G && G.has(x.live), im = safeImg(x.image);
        return '<li>' + (live ? '<span class="gf-pv" data-art="' + esc(x.live) + '"></span>' : im ? '<img class="gf-pv" alt="" loading="lazy" src="' + esc(im) + '">' : icon(x.item, x.category)) + '<div><b>' + esc(x.item) + '</b><small>' + esc(k === 'got' ? x.fromName + ' 送你的' : k === 'sent' ? '送給 ' + x.toName : '自己買的') + '，' + when(x.createdAt) + '</small>' + (x.note ? '<q>' + esc(x.note) + '</q>' : '') + '</div>' +
          (live ? '<button type="button" class="gf-play" data-play="' + esc(x.id) + '" aria-label="再看一次「' + esc(x.item) + '」"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6.500v11l8.500-5.500z" fill="currentColor"/></svg></button>' : '') + '</li>'; }).join('') + '</ul>'
        : msg(IC.box, S.bag.length ? '這一類還沒有東西' : '還沒有任何東西。去挑一份禮物，或等 TA 送你', S.bag.length ? '' : '<button type="button" class="wk-btn-ghost" data-tab="shop">逛商城</button>'));
    main.querySelectorAll('[data-art]').forEach(function (e) { e.style.backgroundImage = 'url(' + G.still(e.dataset.art, 156, 156) + ')'; });
  }

  // ---------- 讀資料 ----------
  function load() {
    S.err = ''; draw();
    Promise.all([api('/api/life/mall'), api('/api/characters').catch(function () { return []; }), api('/api/life/gift-live').catch(function () { return null; })]).then(function (r) {
      S.mall = r[0]; S.live = r[2]; S.chars = (Array.isArray(r[1]) ? r[1] : []).filter(function (c) { return c && c.id && c.name; });
      var q = ''; try { q = new URLSearchParams(location.search).get('to') || ''; } catch (e) { q = ''; }
      var want = S.to || q || ls(TO) || '';
      S.to = want === ME || who(want) ? want : S.chars.length ? S.chars[0].id : ME;
      draw(); var on = main.querySelector('.gf-who[aria-checked="true"]'); if (on) on.parentNode.scrollLeft = Math.max(0, on.offsetLeft - 90);
    }, function (e) { S.err = e && e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '商城讀不到'; draw(); });
  }
  function loadBag() { S.bagErr = false; api('/api/life/inventory').then(function (l) { S.bag = Array.isArray(l) ? l : []; if (S.tab === 'bag') drawBag(); }, function () { S.bagErr = true; if (S.tab === 'bag') drawBag(); }); }
  function art() { var s = document.createElement('script'); s.src = '../yw-gifts-live.js'; s.onload = function () { G = window.YWGifts; if (S.tab === 'bag') { if (S.bag) drawBag(); } else arts(); }; document.head.appendChild(s); }

  // ---------- 心意禮物 ----------
  function live(id) {
    if (!G) { toast('動畫還在載入，等一下再點'); return; }
    var c = who(S.to); if (!c) { toast(S.chars.length ? '這份要送給 TA，先在上面選一位' : '先建立一位角色，才有人收禮物'); return; }
    var bal = { again: false };
    G.sheet({ pick: id, name: c.name, characterId: c.id, dark: night(), api: function (p, b) { return api(p, b); }, onSent: function (r) { bal = r; S.mall.balance = r.balance; S.bag = null; balance(); }, onPlayed: function () { if (!bal.again) toast('送給 ' + c.name + ' 了，回聊天看看 TA 怎麼說'); } });
  }

  // ---------- 確認單 ----------
  function opId() { try { return 'm' + crypto.randomUUID().replace(/-/g, ''); } catch (e) { return 'm' + Date.now().toString(36) + Math.random().toString(36).slice(2, 12); } }
  function open(it, custom) {
    var x = sheet = { it: it, custom: custom, op: opId(), busy: false, focus: document.activeElement }, self = S.to === ME;
    $('gf-sheet-t').textContent = self ? '買給自己' : '送給 ' + toName(S.to);
    $('gf-sheet-b').innerHTML = '<div class="gf-d">' + (it.image ? '<img class="gf-ic" style="object-fit:cover" alt="" src="' + esc(it.image) + '">' : icon(it.name, it.category)) + '<div><b>' + esc(it.name) + '</b><p>' + esc(it.desc) + '</p></div></div>' +
      '<input class="wk-input" id="gf-note" style="width:100%" maxlength="60" placeholder="' + (self ? '備註（可以不寫）' : '附一句話（可以不寫）') + '" aria-label="' + (self ? '備註' : '附一句話') + '"><div class="gf-bill"></div><p class="gf-err" role="alert"></p><div class="gf-go"></div>';
    bill(); $('gf-note').addEventListener('input', function () { x.op = opId(); });
    var el = $('gf-sheet'), sc = $('gf-scrim'); el.hidden = sc.hidden = false; $('gf-scroll').inert = true; void el.offsetWidth; el.classList.add('on'); sc.classList.add('on'); setTimeout(function () { if (sheet === x) $('gf-sheet-x').focus({ preventScroll: true }); }, 60);
  }
  function bill() {
    var x = sheet, b = S.mall.balance, left = b - x.it.price, box = $('gf-sheet-b');
    box.querySelector('.gf-bill').innerHTML = '<div><span>價格</span><b>' + price(x.it.price) + '</b></div><div><span>錢包餘額</span><b>' + fmt(b) + ' 元</b></div>' + (left >= 0 ? '<div><span>買完剩下</span><b>' + fmt(left) + ' 元</b></div>' : '');
    box.querySelector('.gf-err').textContent = left < 0 ? '還差 ' + fmt(-left) + ' 元' : '';
    box.querySelector('.gf-go').innerHTML = (left < 0 ? '<button type="button" class="wk-btn-ghost" data-a="wallet">去錢包看看</button>' : '') + '<button type="button" class="wk-btn" data-a="buy"' + (left < 0 || x.busy ? ' disabled' : '') + '>' + (x.busy ? '處理中…' : S.to === ME ? '買下來' : '送出') + '</button>';
  }
  function shut() { var x = sheet; if (!x) return false; if (x.busy) return true; sheet = null; var el = $('gf-sheet'), sc = $('gf-scrim'); el.classList.remove('on'); sc.classList.remove('on'); $('gf-scroll').inert = false; setTimeout(function () { if (!sheet) el.hidden = sc.hidden = true; }, 360); try { if (x.focus && x.focus.isConnected) x.focus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } return true; }
  function buy() {
    var x = sheet; if (!x || x.busy) return; var note = $('gf-note').value.trim(), to = S.to; x.busy = true; bill();
    var body = { to: to, note: note, opId: x.op }; if (x.custom) body.custom = x.custom; else body.itemId = x.it.id;
    api('/api/life/mall/buy', body).then(function (r) {
      x.busy = false; S.mall.balance = r.balance; S.bag = null; if (x.custom) S.own = { name: '', desc: '', price: '', image: '' }; shut(); draw();
      toast(to === ME ? '買好了，放進我的物品' : '送給 ' + toName(to) + ' 了' + (r.points > 0 ? '，親密度 +' + r.points : ''));
    }, function (e) { x.busy = false; bill(); $('gf-sheet-b').querySelector('.gf-err').textContent = e && e.message && /[\u4e00-\u9fff]/.test(e.message) ? e.message : '沒有送出去，再按一次。不會重複扣款'; });
  }
  function own() {
    var o = S.own, c = S.mall.custom, p = +o.price; if (!o.name.trim()) { toast('先寫名稱'); return; } if (!(p > 0) || p > c.maxPrice) { toast('價格要在 1 到 ' + fmt(c.maxPrice) + ' 元之間'); return; }
    var cu = { name: o.name.trim(), desc: o.desc.trim(), price: p }; if (o.image) cu.image = o.image;
    open({ name: cu.name, desc: cu.desc, price: p, image: o.image, category: '自訂' }, cu);
  }
  function upload(f) {
    var fd = new FormData(); fd.append('file', f, f.name || 'gift.jpg'); toast('照片上傳中…');
    Promise.resolve(W.host.fetch('/api/upload', { method: 'POST', body: fd })).then(function (r) { return r.json().then(function (d) { if (!r.ok || !d.url) throw new Error(d.error || '照片沒有傳上去'); return d.url; }); }).then(function (u) { S.own.image = u; if (S.tab === 'shop' && S.cat === OWN) $('gf-list').innerHTML = listHTML(); }, function (e) { toast(e.message || '照片沒有傳上去'); });
  }

  // ---------- 操作 ----------
  $('gf').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (!b) { if (e.target.id === 'gf-scrim') shut(); return; } var d = b.dataset;
    if (b.id === 'gf-back') { if (!shut()) { if (W && W.back) W.back(); else history.back(); } }
    else if (b.id === 'gf-sheet-x') shut();
    else if (b.id === 'gf-bal' || d.a === 'wallet') { shut(); if (W) W.go('Pay.html'); }
    else if (d.tab) { S.tab = d.tab; $('gf-scroll').scrollTop = 0; draw(); }
    else if (d.to) { S.to = d.to; ls(TO, d.to); var row = b.parentNode.scrollLeft; draw(); var r = main.querySelector('.gf-to'); r.scrollLeft = row; var f = r.querySelector('[aria-checked="true"]'); if (f) f.focus({ preventScroll: true }); }
    else if (d.cat) { S.cat = d.cat; main.querySelectorAll('[data-cat]').forEach(function (x) { x.setAttribute('aria-pressed', String(x.dataset.cat === d.cat)); }); $('gf-list').innerHTML = listHTML(); }
    else if (d.live) live(d.live);
    else if (d.item) { var it = S.mall.items.filter(function (x) { return x.id === d.item; })[0]; if (it) open(it); }
    else if (d.f) { S.bagF = d.f; drawBag(); }
    else if (d.play) { var x = (S.bag || []).filter(function (i) { return i.id === d.play; })[0]; if (x && G) G.play(x.live, { title: x.item, kicker: kind(x) === 'got' ? x.fromName + ' 送你的' : '送給 ' + x.toName, note: x.note }); }
    else if (d.a === 'buy') buy(); else if (d.a === 'own') own(); else if (d.a === 'reload') load(); else if (d.a === 'bag') { S.bag = null; S.bagErr = false; drawBag(); }
    else if (d.a === 'pic') $('gf-file').click(); else if (d.a === 'picoff') { S.own.image = ''; $('gf-list').innerHTML = listHTML(); }
  });
  $('gf').addEventListener('input', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-own'); if (k) S.own[k] = e.target.value; });
  $('gf').addEventListener('change', function (e) { if (e.target.id === 'gf-file') { var f = e.target.files[0]; e.target.value = ''; if (f) upload(f); } });
  $('gf').addEventListener('error', function (e) { if (e.target.tagName === 'IMG' && e.target.closest('.gf-av')) e.target.remove(); }, true);
  $('gf').addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && sheet) { e.preventDefault(); shut(); return; }
    if (e.key === 'Tab' && sheet) { var l = [].filter.call($('gf-sheet').querySelectorAll('button,input'), function (b) { return !b.disabled && b.offsetParent; }), i = l.indexOf(document.activeElement); if (e.shiftKey ? i === 0 : i === l.length - 1) { e.preventDefault(); l[e.shiftKey ? l.length - 1 : 0].focus(); } }
  });
  art(); load();
})();
