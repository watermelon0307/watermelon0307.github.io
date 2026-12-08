/* 角色庫
 * 內建角色先分「官方角色」與「二創角色」（fan）：官方再分現代都市／古風／幻想／科幻；二創依出處（source.type：遊戲、動漫…）再依作品名（source.work）分。
 * 可以搜尋、收藏、看完整檔案，挑喜歡的「認識 TA」（加進聊天）。網址 #official／#fan 直接打開那一類。
 * 資料：GET /api/officials（含 added；fan＝民間二創、note＝來源說明、family＝親情線），POST /api/officials/:id/add → { character, conversationId }。
 * 收藏存在 localStorage「warmth.library.fav」。
 * 「社群」分頁（玩家上傳、審核通過的角色）在 library-community.js：這裡只留掛勾（WarmthLibrary），
 * 網址 #community／#mine／#upload 直接打開社群、我的上傳、上傳我的角色。
 * 「我的角色」分類：你自己建立的角色（GET /api/characters 裡 kind 是 custom／memorial 的），每張卡都有「角色設定」（開 Create.html 的角色設定）。
 */
(function () {
  'use strict';
  var W = window.WOS;
  var root = document.getElementById('lbroot');
  var view = document.getElementById('lbview');
  var sheetWrap = document.getElementById('lbsheet');
  var toastEl = document.getElementById('lbtoast');
  var REDUCE = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CATS = [
    { k: 'all', zh: '全部', c: '#DCE6FF' },
    { k: 'official', zh: '官方角色', c: '#9FC4FF' },
    { k: 'fan', zh: '二創角色', c: '#F6B8D0' },
    { k: 'mine', zh: '我的角色', c: '#B9D7FF' },
    { k: 'community', zh: '社群', c: '#F2B8C6' },
    { k: 'met', zh: '已認識', c: '#B8E6C9' },
    { k: 'fav', zh: '收藏', c: '#F4D58D' }
  ];
  // 官方角色的世界分類（舊資料的 cat）
  var WORLDS = [
    { k: 'urban', zh: '現代都市', en: 'URBAN', c: '#9FC4FF' },
    { k: 'ancient', zh: '古風', en: 'ANCIENT', c: '#E3C69A' },
    { k: 'fantasy', zh: '幻想', en: 'FANTASY', c: '#C7B3F5' },
    { k: 'scifi', zh: '科幻', en: 'SCI-FI', c: '#7FE3E0' }
  ];
  // 二創角色的出處類型（source.type）；沒寫或不認得的歸「其他」
  var FANT = [
    { k: 'game', zh: '遊戲', c: '#F6B8D0' },
    { k: 'anime', zh: '動漫', c: '#FFC4A8' },
    { k: 'novel', zh: '小說', c: '#E9D3A6' },
    { k: 'film', zh: '影劇', c: '#C9C2F2' },
    { k: 'vtuber', zh: 'VTuber', c: '#B5E3F2' },
    { k: 'net', zh: '網路擬人', c: '#A9E6D3' },
    { k: 'other', zh: '其他', c: '#E2E2EA' }
  ];
  var CBY = {}; CATS.forEach(function (c) { CBY[c.k] = c; });
  var WBY = {}; WORLDS.forEach(function (c) { WBY[c.k] = c; });
  var FBY = {}; FANT.forEach(function (c) { FBY[c.k] = c; });
  var S = { list: [], cat: 'all', sub: '', work: '', q: '', loading: true, mine: null };
  function isFan(c) { return !!c.fan; }
  function ftype(c) { var t = c.source && c.source.type; return FBY[t] ? t : 'other'; }
  function fwork(c) { return (c.source && c.source.work) || '未註明出處'; }
  function CM() { var L = window.WarmthLibrary; return L && L.community ? L.community : null; }

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var tT = null;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2400); }
  function favs() { try { return JSON.parse(localStorage.getItem('warmth.library.fav') || '[]') || []; } catch (e) { return []; } }
  function setFav(id, on) { var f = favs().filter(function (x) { return x !== id; }); if (on) f.unshift(id); try { localStorage.setItem('warmth.library.fav', JSON.stringify(f)); } catch (e) { /* 略過 */ } }
  function av(c) { var a = c.avatar || ''; return a.charAt(0) === '/' ? '..' + a : a; }
  // 卡片上的標籤和顏色：官方看世界分類，二創看作品名
  function catOf(c) { return isFan(c) ? { zh: fwork(c), c: FBY[ftype(c)].c } : (WBY[c.cat] || WBY.urban); }
  function inCat(c, k) { return k === 'official' ? !isFan(c) : k === 'fan' ? isFan(c) : true; }
  function inSub(c) {
    if (S.cat === 'official' && S.sub) return (WBY[c.cat] ? c.cat : 'urban') === S.sub;
    if (S.cat === 'fan' && S.sub) return ftype(c) === S.sub && (!S.work || fwork(c) === S.work);
    return true;
  }
  // 第二排（官方：世界；二創：出處類型）與第三排（二創：作品名）
  function subRows() {
    if (S.cat !== 'official' && S.cat !== 'fan') return '';
    var base = S.list.filter(function (c) { return inCat(c, S.cat); });
    var opts = S.cat === 'official' ? WORLDS : FANT;
    var key = S.cat === 'official' ? function (c) { return WBY[c.cat] ? c.cat : 'urban'; } : ftype;
    var h = '<nav class="lb-cats lb-sub" aria-label="' + (S.cat === 'official' ? '世界' : '出處') + '">' +
      '<button class="lb-chip' + (!S.sub ? ' on' : '') + '" style="--c:' + CBY[S.cat].c + '" data-a="sub" data-v="">全部<b>' + base.length + '</b></button>' +
      opts.map(function (o) { var n = base.filter(function (c) { return key(c) === o.k; }).length; return n ? '<button class="lb-chip' + (S.sub === o.k ? ' on' : '') + '" style="--c:' + o.c + '" data-a="sub" data-v="' + o.k + '">' + o.zh + '<b>' + n + '</b></button>' : ''; }).join('') + '</nav>';
    if (S.cat === 'fan' && S.sub) {
      var works = [], cnt = {};
      base.forEach(function (c) { if (ftype(c) !== S.sub) return; var w = fwork(c); if (!cnt[w]) { cnt[w] = 0; works.push(w); } cnt[w]++; });
      h += '<nav class="lb-cats lb-sub lb-works" aria-label="作品">' +
        '<button class="lb-chip' + (!S.work ? ' on' : '') + '" style="--c:' + FBY[S.sub].c + '" data-a="work" data-v="">全部作品</button>' +
        works.map(function (w) { return '<button class="lb-chip' + (S.work === w ? ' on' : '') + '" style="--c:' + FBY[S.sub].c + '" data-a="work" data-v="' + esc(w) + '">' + esc(w) + '<b>' + cnt[w] + '</b></button>'; }).join('') + '</nav>';
    }
    return h;
  }
  function secTitle() {
    if (S.cat === 'all') return '全部角色';
    if (S.cat === 'official' && S.sub) return '官方角色・' + WBY[S.sub].zh;
    if (S.cat === 'fan' && S.work) return '二創角色・' + S.work;
    if (S.cat === 'fan' && S.sub) return '二創角色・' + FBY[S.sub].zh;
    return CBY[S.cat].zh;
  }
  var ICON = {
    back: '<path d="M15 5l-7 7 7 7"/>', search: '<circle cx="11" cy="11" r="6.5"/><path d="M20 20l-4.2-4.2"/>', close: '<path d="M6 6l12 12M18 6L6 18"/>',
    plus: '<path d="M12 5v14M5 12h14"/>', chat: '<path d="M4 12a8 8 0 1 1 14 5.3L19 21l-4.2-1A8 8 0 0 1 4 12z"/>'
  };
  function ic(k) { return '<svg class="i" viewBox="0 0 24 24" aria-hidden="true">' + ICON[k] + '</svg>'; }

  function filtered() {
    var q = S.q.trim().toLowerCase(), fv = favs();
    return S.list.filter(function (c) {
      if (S.cat === 'met' && !c.added) return false;
      if (S.cat === 'fav' && fv.indexOf(c.id) < 0) return false;
      if (!inCat(c, S.cat) || !inSub(c)) return false;
      if (q) {
        var hay = [c.name, c.source && c.source.work, c.source && c.source.en, (c.aliases || []).join(' '), c.occupation, c.tagline, c.district, c.nation, c.persona, c.background, (c.tags && c.tags.core || []).join(' '), (c.likes || []).join(' ')].join(' ').toLowerCase();
        if (hay.indexOf(q) < 0) return false;
      }
      return true;
    });
  }
  function count(k) {
    if (k === 'community') return CM() ? CM().count() : null;
    if (k === 'mine') return S.mine ? S.mine.length : null;
    var fv = favs();
    return S.list.filter(function (c) { return k === 'met' ? c.added : k === 'fav' ? fv.indexOf(c.id) >= 0 : inCat(c, k); }).length;
  }
  function spotlight() {
    if (!S.list.length) return null;
    var d = new Date(), seed = d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate();
    var pool = S.list.filter(function (c) { return !c.added; }); if (!pool.length) pool = S.list;
    return pool[seed % pool.length];
  }

  function render() {
    var h = '<header class="lb-top"><button class="lb-ic" data-a="back" aria-label="返回">' + ic('back') + '</button><div class="t"><b>角色庫</b></div><span style="width:44px"></span></header>';
    var cm = S.cat === 'community' && CM();
    if (cm && cm.sub()) { view.innerHTML = h.replace('<b>角色庫</b>', '<b>' + esc(cm.title()) + '</b>') + cm.html(); return; }   // 上傳、我的上傳：整頁換掉
    h += cm ? cm.hero() : '<section class="lb-hero"><h1>遇見一個新的人。</h1><p>' + S.list.length + ' 位角色，來自不同的城市、年代與世界。每一位都有自己的生活、朋友和說話方式——挑一位，去認識 TA。</p></section>';
    h += '<label class="lb-search">' + ic('search') + '<input id="lbq" type="search" placeholder="' + (cm ? '搜尋社群角色的名字、職業、簡介、作者' : '搜尋名字、職業、喜歡的東西') + '" value="' + esc(S.q) + '" aria-label="搜尋角色"></label>';
    h += '<nav class="lb-cats wk-cap-soft" aria-label="分類" data-wk-capsule="lb-cats">' + CATS.map(function (c) { var n = count(c.k); return '<button class="lb-chip' + (S.cat === c.k ? ' on' : '') + '" style="--c:' + c.c + '" data-a="cat" data-v="' + c.k + '">' + c.zh + (n == null ? '' : '<b>' + n + '</b>') + '</button>'; }).join('') + '</nav>';
    h += subRows();
    if (cm) { view.innerHTML = h + cm.html(); chipInView(); return; }
    if (S.cat === 'mine') { view.innerHTML = h + mineHtml(); paintMine(); return; }
    if (S.loading) return view.innerHTML = h + '<p class="lb-empty">讀取中…</p>';
    var sp = S.cat === 'all' && !S.q ? spotlight() : null;
    if (sp) h += '<button class="lb-spot" style="--c:' + catOf(sp).c + '" data-a="open" data-id="' + esc(sp.id) + '"><img src="' + esc(av(sp)) + '" alt=""><span><span class="k">今日推薦<i>' + esc(catOf(sp).zh) + '</i></span><b>' + esc(sp.name) + '</b><q>' + esc(sp.tagline || sp.relation) + '</q></span></button>';
    var list = filtered();
    if (S.cat === 'fan' && !S.q) h += '<p class="lb-fannote">二創角色是根據既有作品或形象做的同人角色，不是原作官方內容；每位的檔案裡都有出處說明。</p>';
    h += '<div class="lb-sec"><h2>' + esc(secTitle()) + '</h2><small>' + list.length + ' 位</small></div>';
    if (!list.length) h += '<p class="lb-empty">' + (S.cat === 'fav' ? '還沒有收藏。打開角色檔案按 ☆ 收藏。' : S.cat === 'met' ? '還沒有認識任何角色。' : '沒有符合的角色。') + '</p>';
    else h += '<div class="lb-grid">' + list.map(cardHtml).join('') + '</div>';
    h += '<button class="lb-make" data-a="create"><span class="o">' + ic('plus') + '</span><span><b>做一位自己的角色</b><small>快速建立、詳細設定，或讓 AI 幫你寫</small></span></button>';
    view.innerHTML = h;
  }
  // 選中的分類在畫面外（例如「社群」在最右邊）就捲過去
  function chipInView() {
    var nav = view.querySelector('.lb-cats'), on = nav && nav.querySelector('.lb-chip.on');
    if (!on || (on.offsetLeft >= nav.scrollLeft && on.offsetLeft + on.offsetWidth <= nav.scrollLeft + nav.clientWidth)) return;
    nav.scrollLeft = Math.max(0, on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2);
  }
  function cardHtml(c) {
    var k = catOf(c), fv = favs().indexOf(c.id) >= 0, tags = (c.tags && c.tags.core) || [];
    return '<button class="lb-card" style="--c:' + k.c + '" data-a="open" data-id="' + esc(c.id) + '"><span class="pic"><img src="' + esc(av(c)) + '" alt="" loading="lazy"><span class="cat">' + esc(k.zh || '') + '</span>' + (c.added ? '<span class="met">已認識</span>' : '') + (fv ? '<span class="fav" aria-label="已收藏">★</span>' : '') + '</span>' +
      '<span class="tx"><b>' + esc(c.name) + '</b><span class="oc">' + esc(c.occupation || c.nation || '') + '</span>' + (tags.length ? '<span class="tg">' + tags.slice(0, 3).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</span>' : '') + '</span></button>';
  }


  // ---------- 我的角色（自己建立的）：每張卡都能進「角色設定」 ----------
  // 角色設定在角色創建那一頁（create-edit.js）：記下要開哪一位，再打開它
  function openCharSet(id) {
    try { sessionStorage.setItem('warmth.charset.open', JSON.stringify({ id: id, t: Date.now() })); } catch (e) { /* 略過 */ }
    W.go('Create.html');
  }
  function loadMine() {
    if (!W || !W.live) return;
    W.api('/api/characters').then(function (L) {
      S.mine = (Array.isArray(L) ? L : []).filter(function (c) { return c.kind === 'custom' || c.kind === 'memorial'; });
      S.mineErr = false;
      if (S.cat === 'mine' || sheetWrap.hidden) render();
    }, function () { if (!S.mine) { S.mine = []; S.mineErr = true; if (S.cat === 'mine') render(); } });
  }
  var blobs = {};
  function paintMine() {   // 自己上傳的頭像放在頁內後端，要請外殼讀回來
    Array.prototype.forEach.call(root.querySelectorAll('img[data-up]'), function (im) {
      var u = im.getAttribute('data-up');
      if (blobs[u]) { im.src = blobs[u]; im.hidden = false; var m = im.nextElementSibling; if (m) m.hidden = true; return; }
      if (blobs[u] === '' || !(W && W.host && W.host.fetch)) return;
      blobs[u] = '';
      Promise.resolve(W.host.fetch(u)).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { blobs[u] = URL.createObjectURL(b); paintMine(); }, function () { /* 沒有圖就顯示名字 */ });
    });
  }
  function mineFace(c) {
    var a = c.avatar || '', up = /^\/uploads\//.test(a), src = a && !up ? av(c) : '';
    return (a ? '<img alt="" ' + (up ? 'data-up="' + esc(a) + '" hidden' : 'src="' + esc(src) + '"') + '>' : '') + '<span class="mono"' + (a && !up ? ' hidden' : '') + '>' + esc(Array.from(String(c.name || '✦')).pop()) + '</span>';
  }
  function mineHtml() {
    if (!S.mine) return '<p class="lb-empty">讀取中…</p>';
    var q = S.q.trim().toLowerCase(), list = S.mine.filter(function (c) { return !q || [c.name, c.data && c.data.occupation, c.data && c.data.persona].join(' ').toLowerCase().indexOf(q) >= 0; });
    var h = '<div class="lb-sec"><h2>我的角色</h2><small>' + list.length + ' 位</small></div>';
    if (!list.length) h += '<p class="lb-empty">' + (S.mineErr ? '讀不到你的角色，等一下再試。' : S.mine.length ? '沒有符合的角色。' : '你還沒有自己建立的角色。') + '</p>';
    else h += '<div class="lb-grid">' + list.map(function (c) {
      var d = c.data || {}, tags = (d.tags && d.tags.core) || [];
      return '<div class="lb-card lb-mine" style="--c:#B9D7FF"><button class="lb-minetop" data-a="open-mine" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 的檔案"><span class="pic">' + mineFace(c) + '</span>' +
        '<span class="tx"><b>' + esc(c.name) + '</b><span class="oc">' + esc(d.occupation || d.relation || '') + '</span>' + (tags.length ? '<span class="tg">' + tags.slice(0, 3).map(function (t) { return '<span>' + esc(t) + '</span>'; }).join('') + '</span>' : '') + '</span></button>' +
        '<button class="lb-mineset" data-a="cset" data-id="' + esc(c.id) + '" aria-label="' + esc(c.name) + ' 的角色設定">角色設定</button></div>';
    }).join('') + '</div>';
    h += '<button class="lb-make" data-a="create"><span class="o">' + ic('plus') + '</span><span><b>做一位自己的角色</b><small>快速建立、詳細設定，或讓 AI 幫你寫</small></span></button>';
    return h;
  }
  function openMine(id) {
    var c = (S.mine || []).filter(function (x) { return x.id === id; })[0]; if (!c) return;
    var d = c.data || {}, meta = [d.age ? d.age + (/[歲岁]/.test(d.age) ? '' : ' 歲') : '', d.gender].filter(Boolean).join('　');
    var h = '<div class="lb-cover lb-minecover" style="--c:#B9D7FF"><button class="lb-ic x" data-a="close" aria-label="關閉">' + ic('close') + '</button><span class="pic">' + mineFace(c) + '</span><span class="w">我的角色</span></div>';
    h += '<div class="lb-name" style="--c:#B9D7FF"><h2>' + esc(c.name) + '</h2><div class="m">' + esc(d.occupation || '') + (meta ? (d.occupation ? '<br>' : '') + esc(meta) : '') + '</div>' + (d.tagline ? '<q>' + esc(d.tagline) + '</q>' : '') + '</div>';
    if (d.relation) h += blk('', '你們的關係', '<p>' + esc(d.relation) + '</p>');
    if (d.persona) h += blk('', '個性', '<p>' + esc(d.persona) + '</p>');
    if (d.appearance) h += blk('', '外貌', '<p>' + esc(d.appearance) + '</p>');
    if (d.background) h += blk('', '背景', '<p>' + esc(d.background) + '</p>');
    if (d.opening) h += blk('', 'TA 的第一句話', '<div class="lb-bub">' + esc(d.opening) + '</div>');
    h += '<section class="lb-blk"><p class="lb-minenote">這是你自己建立的角色，只存在你這台裝置上。想改名字、頭像、人設，按下面的「角色設定」。</p></section>';
    var foot = '<div class="lb-foot" style="--c:#B9D7FF"><button class="lb-btn" data-a="cset" data-id="' + esc(c.id) + '">角色設定</button><button class="lb-btn pri" data-a="chat-mine" data-id="' + esc(c.id) + '">' + ic('chat') + '去聊天</button></div>';
    sheet(h, foot, c.name + ' 的檔案');
    paintMine();
  }

  // ---------- 角色檔案 ----------
  var cur = null;
  function open(id) {
    var c = S.list.filter(function (x) { return x.id === id; })[0]; if (!c) return;
    cur = c;
    var k = catOf(c), fv = favs().indexOf(c.id) >= 0;
    var bd = /^(\d{2})-(\d{2})$/.exec(c.birthday || '');
    var meta = [c.age ? c.age + (/[歲岁]/.test(c.age) ? '' : ' 歲') : '', c.gender, bd ? (+bd[1]) + ' 月 ' + (+bd[2]) + ' 日生' : '', c.zodiac, c.nation].filter(Boolean).join('　');
    var h = '<div class="lb-cover" style="--c:' + k.c + '"><button class="lb-ic x" data-a="close" aria-label="關閉">' + ic('close') + '</button><img src="' + esc(av(c)) + '" alt=""><span class="w">' + esc(k.zh || '') + '<br>' + esc(c.district || '') + '</span></div>';
    h += '<div class="lb-name" style="--c:' + k.c + '"><h2>' + esc(c.name) + '</h2><div class="m">' + esc(c.occupation || '') + (meta ? '<br>' + esc(meta) : '') + '</div>' + (c.tagline ? '<q>' + esc(c.tagline) + '</q>' : '') + '</div>';
    if (c.relation) h += blk('YOU & ' + (c.gender === '女' ? 'HER' : 'THEM'), '你們的關係', '<p>' + esc(c.relation) + '</p>' + (c.family ? '<p class="lb-kin">親情線：' + (c.gender === '女' ? '她' : 'TA') + '永遠是家人，不會發展成戀愛關係，這一點沒辦法更改。</p>' : ''));
    if (c.persona) h += blk('PERSONA', '個性', '<p>' + esc(c.persona) + '</p>');
    if (c.appearance) h += blk('APPEARANCE', '外貌', '<p>' + esc(c.appearance) + '</p>');
    var SC = c.showcase || {};
    if (Array.isArray(SC.traits) && SC.traits.length) {
      // 角色自己寫的性格數值（例如大肥魚的軟萌 95、內心戲 100）：比遊戲通用的五條更像 TA
      h += blk('TRAITS', '性格', '<div class="lb-bars" style="--c:' + k.c + '">' + SC.traits.slice(0, 12).map(function (r) { return '<span>' + esc(r[0]) + '</span><i style="--v:' + Math.max(0, Math.min(100, +r[1] || 0)) + '%" aria-label="' + esc(r[0]) + ' ' + (+r[1] || 0) + '"></i>'; }).join('') + '</div>');
    } else if (c.personality) {
      var P = c.personality, rows = [['理性', P.rational], ['幽默', P.humor], ['同理', P.empathy], ['黏人', P.clingy], ['直率', P.candor]];
      h += blk('TRAITS', '性格傾向（遊戲初始值）', '<div class="lb-bars" style="--c:' + k.c + '">' + rows.map(function (r) { return '<span>' + r[0] + '</span><i style="--v:' + (r[1] || 0) + '%"></i>'; }).join('') + '</div>');
    }
    if (c.likes && c.likes.length) h += blk('LIKES', '喜歡', '<div class="lb-pills">' + c.likes.slice(0, 10).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>');
    if (c.dislikes && c.dislikes.length) h += blk('DISLIKES', '不喜歡', '<div class="lb-pills no">' + c.dislikes.slice(0, 8).map(function (x) { return '<span>' + esc(x) + '</span>'; }).join('') + '</div>');
    if (c.speech && c.speech.catchphrases && c.speech.catchphrases.length) h += blk('VOICE', '說話的樣子', '<div class="lb-pills">' + c.speech.catchphrases.map(function (x) { return '<span>「' + esc(x) + '」</span>'; }).join('') + '</div>');
    if (Array.isArray(SC.lexicon) && SC.lexicon.length) h += blk('HER WORDS', (c.gender === '女' ? '她' : 'TA') + '的說法', '<dl class="lb-lex">' + SC.lexicon.slice(0, 20).map(function (x) { return '<div><dt>' + esc(x[0]) + '</dt><dd>' + esc(x[1]) + '</dd></div>'; }).join('') + '</dl>');
    if (c.opening) h += blk('FIRST MESSAGE', 'TA 會先傳來', '<div class="lb-bub">' + esc(c.opening) + '</div>');
    if (c.circle && c.circle.length) {
      h += blk('CIRCLE', '身邊的人', '<div class="lb-circle">' + c.circle.map(function (p) {
        var lib = S.list.filter(function (x) { return x.name === p.name; })[0];
        return '<button class="lb-person" style="--c:' + k.c + '"' + (lib ? ' data-a="open" data-id="' + esc(lib.id) + '"' : ' disabled') + '>' + (lib ? '<img src="' + esc(av(lib)) + '" alt="">' : '<span class="ph">' + esc(p.name.charAt(0)) + '</span>') + '<span><b>' + esc(p.name) + '</b><small>' + esc(p.role) + (p.line ? '・' + esc(p.line) : '') + '</small></span>' + (lib ? '<span class="go">也在角色庫 ›</span>' : '') + '</button>';
      }).join('') + '</div>');
    }
    if (c.background) h += blk('STORY', '背景', '<p>' + esc(c.background) + '</p>');
    if (isFan(c)) h += blk('SOURCE', '出處', '<p class="lb-src"><span>二創角色</span><span>' + esc(FBY[ftype(c)].zh) + '</span><b>' + esc(fwork(c)) + (c.source && c.source.en && c.source.en !== fwork(c) ? '<small>' + esc(c.source.en) + '</small>' : '') + '</b></p>' + (c.note ? '<p class="lb-srcnote">' + esc(c.note) + '</p>' : ''));
    var foot = '<div class="lb-foot" style="--c:' + k.c + '"><button class="lb-btn star" data-a="fav" aria-pressed="' + fv + '" aria-label="收藏">' + (fv ? '★' : '☆') + '</button>' +
      (c.added ? '<button class="lb-btn lb-cset" data-a="cset" data-id="' + esc(c.id) + '">角色設定</button>' : '') +
      '<button class="lb-btn pri" data-a="' + (c.added ? 'chat' : 'add') + '">' + ic('chat') + (c.added ? '去聊天' : '認識 ' + esc(c.name)) + '</button></div>';
    sheet(h, foot, c.name + ' 的檔案');
  }
  // ---------- 認識之前：先改開場白 ----------
  // 每個角色有自己固定的開場白；按「認識 TA」先到這一步，可以照原樣認識，也可以改成自己想要的開頭（內建角色、社群角色共用這一頁）。
  // o：{ name, opening, color, back() }；done(edit, btn)：edit = { opening, changed, callUser }
  var PRE = null;
  function preAdd(o, done) {
    PRE = { o: o, done: done, orig: String(o.opening || '').trim() };
    var h = '<div class="lb-pre" style="--c:' + esc(o.color || '#B9D7FF') + '">' +
      '<button class="lb-ic x" data-a="pre-back" aria-label="回到檔案">' + ic('back') + '</button>' +
      '<small>BEFORE YOU MEET</small><h2>認識 ' + esc(o.name) + ' 之前</h2>' +
      '<p class="lb-pre-p">' + (PRE.orig ? 'TA 有自己的開場白。想換個方式開始，可以先改一改；不改就照 TA 原本的來。' : 'TA 沒有寫開場白。想讓 TA 先開口，可以在這裡寫。') + '</p>' +
      '<label class="lb-fld" for="lbpo"><span>TA 傳給你的第一句話</span><i id="lbpn"></i></label>' +
      '<textarea id="lbpo" class="lb-ta" rows="5" maxlength="300" placeholder="例如：在嗎。剛下班，想到你。">' + esc(PRE.orig) + '</textarea>' +
      '<p class="lb-pre-hint">換行就是分開傳的訊息。清空的話，TA 不會先傳訊息，由你先開口。</p>' +
      (PRE.orig ? '<button class="lb-pre-reset" data-a="pre-reset" hidden>換回 TA 原本的開場白</button>' : '') +
      '<label class="lb-fld" for="lbpc"><span>TA 怎麼叫你</span><i>選填</i></label>' +
      '<input id="lbpc" class="lb-in" maxlength="20" placeholder="不填就照你的暱稱" autocomplete="off">' +
      '<p class="lb-pre-hint">名字、人設、頭像這些，認識之後到「角色設定」隨時可以改。</p></div>';
    var foot = '<div class="lb-foot" style="--c:' + esc(o.color || '#B9D7FF') + '"><button class="lb-btn" data-a="pre-back">返回</button><button class="lb-btn pri" data-a="pre-go">' + ic('chat') + '<span>認識 ' + esc(o.name) + '</span></button></div>';
    sheet(h, foot, '認識 ' + o.name + ' 之前');
    preSync();
  }
  function preSync() {
    var ta = document.getElementById('lbpo'), n = document.getElementById('lbpn'), rs = sheetWrap.querySelector('[data-a="pre-reset"]');
    if (!ta || !PRE) return;
    if (n) n.textContent = Array.from(ta.value).length + ' / 300';
    if (rs) rs.hidden = ta.value.trim() === PRE.orig;
  }
  function preEdit() {
    var ta = document.getElementById('lbpo'), cu = document.getElementById('lbpc');
    var op = ta ? ta.value.replace(/\r/g, '').trim().slice(0, 300) : PRE.orig;
    return { opening: op, changed: op !== PRE.orig, callUser: cu ? cu.value.trim().slice(0, 20) : '' };
  }
  function sheet(body, foot, label) {
    sheetWrap.hidden = false; sheetWrap.classList.remove('out');
    sheetWrap.innerHTML = '<div class="lb-dim" data-a="close"></div><div class="lb-sheet" role="dialog" aria-modal="true" aria-label="' + esc(label || '') + '"><div class="lb-sbody">' + body + '</div>' + (foot || '') + '</div>';
  }
  function blk(en, zh, body) { return '<section class="lb-blk"><h3>' + esc(zh) + '</h3>' + body + '</section>'; }
  function close() {
    if (sheetWrap.hidden) return;
    sheetWrap.classList.add('out');
    setTimeout(function () { sheetWrap.hidden = true; sheetWrap.innerHTML = ''; sheetWrap.classList.remove('out'); }, REDUCE ? 10 : 300);
  }
  function goChat(convId) {
    try { localStorage.setItem('warmth.openConv', JSON.stringify({ id: convId, t: Date.now() })); } catch (e) { /* 略過 */ }
    W.go('Main.dc.html');
  }

  root.addEventListener('click', function (e) {
    var b = e.target.closest('[data-a]'); if (!b || !root.contains(b) || b.disabled) return;
    var a = b.getAttribute('data-a');
    if (a === 'back') { if (!sheetWrap.hidden) close(); else if (S.cat === 'community' && CM() && CM().back()) render(); else W.back(); }
    else if (a === 'close') close();
    else if (a === 'sub') { S.sub = b.getAttribute('data-v'); S.work = ''; render(); }
    else if (a === 'work') { S.work = b.getAttribute('data-v'); render(); }
    else if (a === 'cat') { var was = S.cat; S.cat = b.getAttribute('data-v'); S.sub = ''; S.work = ''; if (S.cat === 'community' && CM()) CM().enter(was !== 'community'); render(); }
    else if (a === 'open') open(b.getAttribute('data-id'));
    else if (a === 'open-mine') openMine(b.getAttribute('data-id'));
    else if (a === 'cset') openCharSet(b.getAttribute('data-id'));
    else if (a === 'chat-mine') {
      b.disabled = true;
      W.api('/api/characters/' + encodeURIComponent(b.getAttribute('data-id')) + '/home').then(function (x) { b.disabled = false; if (x && x.conversationId) goChat(x.conversationId); else toast('找不到和 TA 的聊天室'); }, function () { b.disabled = false; toast('找不到和 TA 的聊天室'); });
    }
    else if (a === 'create') W.go('Create.html');
    else if (a === 'fav') { var on = favs().indexOf(cur.id) < 0; setFav(cur.id, on); b.textContent = on ? '★' : '☆'; b.setAttribute('aria-pressed', String(on)); toast(on ? '收藏了 ' + cur.name : '取消收藏'); render(); }
    else if (a === 'add') {
      var c0 = cur;
      preAdd({ name: c0.name, opening: c0.opening, color: catOf(c0).c, back: function () { open(c0.id); } }, function (ed, btn) {
        var lab = btn.lastChild, body = {};
        if (ed.changed) body.opening = ed.opening;
        if (ed.callUser) body.callUser = ed.callUser;
        btn.disabled = true; lab.textContent = '正在打招呼…';
        W.api('/api/officials/' + encodeURIComponent(c0.id) + '/add', { body: body }).then(function (r) {
          c0.added = true; if (ed.changed) c0.opening = ed.opening;
          toast('認識了 ' + c0.name + (ed.opening ? '，TA 已經傳訊息給你了' : '，去跟 TA 說第一句話吧'));
          setTimeout(function () { goChat(r.conversationId); }, 700);
        }, function (er) { btn.disabled = false; lab.textContent = '再試一次'; toast(er && er.message ? er.message : '沒有加成功'); });
      });
    }
    else if (a === 'pre-back') { var bk = PRE && PRE.o.back; PRE = null; if (bk) bk(); else close(); }
    else if (a === 'pre-reset') { var ta0 = document.getElementById('lbpo'); if (ta0 && PRE) { ta0.value = PRE.orig; preSync(); ta0.focus(); } }
    else if (a === 'pre-go') { if (PRE) PRE.done(preEdit(), b); }
    else if (a === 'chat') {
      W.api('/api/officials/' + encodeURIComponent(cur.id) + '/add', { body: {} }).then(function (r) { goChat(r.conversationId); }, function () { W.go('Main.dc.html'); });
    }
    else if (CM()) CM().click(a, b, e);
  });
  view.addEventListener('input', function (e) {
    if (e.target.id !== 'lbq') return;
    S.q = e.target.value; var pos = e.target.selectionStart;
    if (S.cat === 'community' && CM()) { CM().query(S.q); return; }   // 社群：停手一下再到伺服器搜尋，結果回來才重畫
    render();
    var q = document.getElementById('lbq'); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (er) { /* 略過 */ } }
  });
  sheetWrap.addEventListener('input', function (e) { if (e.target.id === 'lbpo') preSync(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') close(); });

  // 給 library-community.js（社群分頁）用的掛勾
  window.WarmthLibrary = Object.assign(window.WarmthLibrary || {}, { S: S, render: render, toast: toast, esc: esc, ic: ic, blk: blk, sheet: sheet, close: close, goChat: goChat, sheetWrap: sheetWrap, view: view, openCharSet: openCharSet, preAdd: preAdd });
  var want = location.hash ? decodeURIComponent(location.hash.slice(1)) : null;
  if (want === 'my') { S.cat = 'mine'; want = null; }
  if (want === 'official' || want === 'fan') { S.cat = want; want = null; }   // #my：直接看「我的角色」
  if (/^(community|mine|upload)$/.test(want || '')) { S.cat = 'community'; if (CM()) CM().enter(true, want); want = null; }
  render();
  if (!W || !W.live) { S.loading = false; view.insertAdjacentHTML('beforeend', '<p class="lb-empty">角色庫要在 WARMTH OS 裡打開。</p>'); return; }
  loadMine();
  // 從角色設定回來（改了名字、刪掉了）：清單重讀一次
  ['wos:shown', 'wos:uncovered'].forEach(function (ev) { document.addEventListener(ev, function () { if (S.cat === 'mine') close(); loadMine(); }); });
  W.api('/api/officials').then(function (list) {
    S.list = (Array.isArray(list) ? list : []).slice().sort(function (a, b) { return (a.added === b.added ? 0 : a.added ? 1 : -1); });
    S.loading = false; render();
    if (want) open(want);
  }, function () { S.loading = false; render(); toast('讀不到角色庫'); });
})();
