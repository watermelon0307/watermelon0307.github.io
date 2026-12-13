/* 情侶空間（os/Couple.html；後端 /api/couple…，在 index.app.js 的「情侶空間」那一段）
 * 由 TA 發邀請（聊天裡的邀請卡、或這一頁），你在這裡接受。接受之後四個分頁：
 *   我們：日子、心情、每日一問、約定、兌換券、信箱（畫面在 couple-us.js，這裡只接上分頁與點擊）
 *   回憶：TA 和你一起寫的相簿（TA 會自己從記憶卡、聊天亮點存，也能改寫自己寫的；你可以新增、編輯、刪除、置頂、附照片）
 *   布置：用抽到的貼紙布置你們的小房間（每天免費抽一次；TA 會自己布置，也可以請 TA 重新布置，或自己拖、轉、放大縮小）
 *   情頭：空間頭像和論壇情頭分開設，TA 從已經有的套組裡挑一對，你可以改
 * 誰能邀請、什麼時候，全部由後端決定（成年、戀愛路線、不是家人、走到「戀人」）；這一頁只顯示結果，沒有自己建立空間的按鈕。
 * 情頭會在這一頁合成成方圖存回後端（/uploads/…），論壇等其他畫面用 GET /api/couple 讀。 */
(function () {
  'use strict';
  var W = window.WOS, ART = window.CoupleArt;
  var root = document.getElementById('cproot'), view = document.getElementById('cpview'), sheet = document.getElementById('cpsheet'), scrim = document.getElementById('cpscrim'), toastEl = document.getElementById('cptoast');
  var menuBtn = root.querySelector('[data-a="menu"]');
  function $(s, r) { return (r || root).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || root).querySelectorAll(s)); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function svg(d) { return '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + d + '"/></svg>'; }
  var IC = {
    plus: 'M12 5v14M5 12h14',
    spark: 'M12 3.5l1.9 5.1 5.1 1.9-5.1 1.9L12 17.5l-1.9-5.1L5 10.5l5.1-1.9z',
    pin: 'M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6',
    edit: 'M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4',
    trash: 'M5 7h14M10 7V4.5h4V7M7 7l1 13h8l1-13',
    gift: 'M4 10h16v4H4zM6 14h12v6H6zM12 10v10M12 10c-1.5-3-5-4.5-5.5-2.5S10 10 12 10zm0 0c1.5-3 5-4.5 5.5-2.5S14 10 12 10z',
    move: 'M12 3v18M3 12h18M12 3l-2.5 2.5M12 3l2.5 2.5M12 21l-2.5-2.5M12 21l2.5-2.5M3 12l2.5-2.5M3 12l2.5 2.5M21 12l-2.5-2.5M21 12l-2.5 2.5',
    minus: 'M6 12h12', rotL: 'M7 8a7 7 0 1 1-1.5 6M7 3.5V8h4.5', rotR: 'M17 8a7 7 0 1 0 1.5 6M17 3.5V8h-4.5', front: 'M5 9h10v10H5zM9 5h10v10',
    x: 'M6 6l12 12M18 6L6 18', swap: 'M7 7h11l-3-3M17 17H6l3 3', photo: 'M4 7.5h3l1.5-2h7l1.5 2h3v11H4zM12 15.5a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    lock: 'M7 11V8a5 5 0 0 1 10 0v3M5.5 11h13v9h-13z', check: 'M5 12.5l4.5 4.5L19 7.5', back: 'M15 5l-7 7 7 7'
  };
  var tT = 0;
  function toast(m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 3200); }
  function ss(k, v) { try { if (v === undefined) return sessionStorage.getItem(k) || ''; sessionStorage.setItem(k, v); } catch (e) { /* 略過 */ } return ''; }

  // ---------- 後端 ----------
  function api(path, opt) { if (W && W.live && W.api) return W.api(path, opt || {}); return Promise.reject(new Error('請從 WARMTH 手機裡打開情侶空間')); }
  function hostFetch(u, o) { try { if (W && W.host && W.host.fetch) return W.host.fetch(u, o); } catch (e) { /* 略過 */ } return fetch(u, o); }
  function upload(blob, name) {
    var FD = FormData;
    try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
    var fd = new FD(); fd.append('file', blob, name || 'photo.jpg');
    return Promise.resolve(hostFetch('/api/upload', { method: 'POST', body: fd })).then(function (r) {
      return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
    });
  }
  var media = {};
  function imgURL(u) {
    u = String(u || '');
    if (!u) return '';
    if (!/^\/uploads\//.test(u)) return u;
    var e = media[u];
    if (e) return e.url;
    media[u] = { url: '' };
    Promise.resolve(hostFetch(u)).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { media[u] = { url: URL.createObjectURL(b) }; paintImgs(); }, function () { media[u] = { url: '', err: true }; });
    return '';
  }
  function paintImgs() {
    $$('[data-img]').forEach(function (el) {
      var u = imgURL(el.getAttribute('data-img'));
      if (u && !el.classList.contains('has')) { el.style.backgroundImage = 'url("' + u.replace(/"/g, '%22') + '")'; el.classList.add('has'); }
    });
  }
  function shrink(file, max) {
    return new Promise(function (res, rej) {
      var url = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        try {
          var k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), cv = document.createElement('canvas');
          cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
          var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height);
          URL.revokeObjectURL(url);
          cv.toBlob(function (b) { if (b) res(b); else rej(new Error('這張圖讀不出來')); }, 'image/jpeg', 0.86);
        } catch (e) { URL.revokeObjectURL(url); rej(e); }
      };
      im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('這張圖讀不出來')); };
      im.src = url;
    });
  }

  // ---------- 狀態 ----------
  var S = { st: null, err: '', cur: ss('cp.cur'), tab: ss('cp.tab') || 'us', sub: ss('cp.sub'), slot: 'space', edit: false, work: null, sel: '', busy: '', synced: {} };
  var HASH_INV = (String(location.hash).match(/invite=([\w-]+)/) || [])[1] || '';
  function space() { var st = S.st; if (!st) return null; for (var i = 0; i < st.spaces.length; i++) if (st.spaces[i].characterId === S.cur) return st.spaces[i]; return st.spaces[0] || null; }
  function catSet(id) { var a = (S.st && S.st.catalog.sets) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function catStk(id) { var a = (S.st && S.st.catalog.stickers) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return { id: id, n: id, r: 1, s: 'us', z: 'any' }; }
  var loadQ = null;
  function load(check) {
    if (loadQ) return loadQ;
    var pr = check ? api('/api/couple/check', { method: 'POST', body: {} }).then(function (r) { return r.state; }) : api('/api/couple/state');
    loadQ = pr.then(function (st) {
      S.st = st; S.err = '';
      var sp = space(); S.cur = sp ? sp.characterId : ''; if (S.cur) ss('cp.cur', S.cur);
      render(); syncImages();
    }, function (e) { S.err = (e && e.message) || '讀不到情侶空間'; render(); }).then(function () { loadQ = null; });
    return loadQ;
  }
  var reloadT = 0;
  function reloadSoon() { clearTimeout(reloadT); reloadT = setTimeout(function () { if (!S.edit && sheet.hidden) load(false); }, 400); }

  // ---------- 頭像 ----------
  function photo(url, name, bg) {
    var ini = esc(String(name || '').trim().charAt(0) || '·');
    return '<span class="ph"' + (bg ? ' style="background-color:' + esc(bg) + '"' : '') + (url ? ' data-img="' + esc(url) + '"' : '') + '><i>' + ini + '</i></span>';
  }
  function av(side, name, D) {
    D = D || 72;
    if (side.frame && side.hole) {
      var h = side.hole, k = D / (2 * h.r);
      return '<span class="cp-av fr" style="width:' + D + 'px;height:' + D + 'px;--d:' + D + 'px">' + photo(side.avatar, name) +
        '<img src="' + esc(String(side.frame).replace(/^os\//, '')) + '" alt="" draggable="false" style="width:' + (h.w * k).toFixed(1) + 'px;left:' + (D / 2 - h.cx * k).toFixed(1) + 'px;top:' + (D / 2 - h.cy * k).toFixed(1) + 'px"></span>';
    }
    return '<span class="cp-av rg' + (side.ring === 'transparent' ? ' pl' : '') + '" style="width:' + D + 'px;height:' + D + 'px;--d:' + D + 'px;--ring:' + esc(side.ring || '#E2A98F') + '">' + photo(side.avatar, name, side.bg || '') + (side.mark ? '<span class="mk">' + ART.mark(side.mark) + '</span>' : '') + '</span>';
  }
  function pair(a, D, sp) { return '<div class="cp-duo" style="--d:' + D + 'px">' + av(a.char, sp.name, D) + '<i class="cp-hrt">' + ART.heart() + '</i>' + av(a.me, S.st.user.name, D) + '</div>'; }
  // 從套組目錄做出一對（給「換成哪一組」的預覽）
  function sideOf(part, url) {
    var f = part.frame ? S.st.catalog.frames[part.frame] : null;
    return { avatar: url, frame: f ? 'frame-pack/' + part.frame + '.webp' : null, hole: f, ring: part.ring || null, bg: part.bg || null, mark: part.mark || null };
  }
  function setPair(set, sp, D, swap) {
    var a = sideOf(swap ? set.b : set.a, sp.avatar), b = sideOf(swap ? set.a : set.b, S.st.user.avatar);
    return pair({ char: a, me: b }, D, sp);
  }

  // ---------- 畫面 ----------
  function md(d) { var p = String(d || '').split('-'); return p.length === 3 ? [+p[1] + '/' + +p[2], p[0]] : ['', '']; }
  function ymd(t) { if (typeof t === 'string') { var p = t.split('-'); return p[0] + '.' + +p[1] + '.' + +p[2]; } var d = new Date(t); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); }
  function render() {
    var keep = view.scrollTop;
    var deep = !!(space() && S.tab === 'us' && S.sub && US.has(S.sub));   // 「我們」裡面的某一頁：標題換成那一頁的名字，返回鍵回到首頁
    menuBtn.hidden = !space() || deep;
    titleEl.textContent = deep ? US.title(S.sub) : '情侶空間';
    if (!S.st) { view.innerHTML = S.err ? '<div class="cp-empty"><b>打不開</b><p>' + esc(S.err) + '</p><button type="button" class="cp-ghost" data-a="retry">再試一次</button></div>' : '<p class="cp-loading" role="status">打開中…</p>'; return; }
    var sp = space();
    view.innerHTML = sp ? spaceHTML(sp) : emptyHTML();
    paintImgs();
    if (sp && S.tab === 'deco') bindBoard();
    view.scrollTop = keep;
    if (HASH_INV) {
      var el = document.getElementById('inv-' + HASH_INV);
      HASH_INV = '';
      if (el) { el.classList.add('hi'); try { el.scrollIntoView({ block: 'center' }); } catch (e) { /* 略過 */ } }
    }
  }
  function inviteHTML(v) {
    var left = Math.max(1, Math.ceil((v.expiresAt - Date.now()) / 864e5));
    return '<article class="cp-inv" id="inv-' + esc(v.id) + '"><div class="cp-inv-h">' + av({ avatar: v.avatar, ring: '#E9A2B4', bg: '#FCE8EE' }, v.name, 46) +
      '<span><b>' + esc(v.name) + '</b><small>邀請你一起建立情侶空間</small></span></div>' +
      '<blockquote>' + esc(v.line) + '</blockquote>' +
      '<div class="cp-row2"><button type="button" class="cp-btn" data-a="accept" data-id="' + esc(v.id) + '">接受邀請</button><button type="button" class="cp-ghost" data-a="decline" data-id="' + esc(v.id) + '">再想想</button></div>' +
      '<small class="cp-fine">還有 ' + left + ' 天可以回覆；說「再想想」也沒關係，過一陣子 TA 可能會再問一次。</small></article>';
  }
  var STEPS = [['一起保存回憶', '把在一起的日子存成一本相簿'], ['布置你們的空間', '用抽到的貼紙，布置一個小房間'], ['換上專屬情頭', '空間頭像和論壇情頭，一人一半']];
  var COLS = [['保存回憶', 'TA 會把聊天裡重要的時刻存進來，也會改寫自己寫的；你也可以寫。'], ['布置空間', '抽到貼紙之後，TA 會用已經有的貼紙布置；你也可以自己擺。'], ['情侶頭像', '空間頭像和論壇情頭分開設，TA 從已經有的套組裡挑。']];
  function emptyHTML() {
    var st = S.st, h = '<section class="cp-hero"><p class="cp-kick">Two of us</p><h1>情侶空間</h1><p>由 TA 發出邀請，你在這裡接受。</p></section>';
    if (st.invites.length) h += '<h2 class="cp-h">等你回覆的邀請</h2>' + st.invites.map(inviteHTML).join('');
    h += '<section class="cp-steps" aria-label="情侶空間的三件事"><ol>' + STEPS.map(function (s, i) { return '<li><i>' + (i + 1) + '</i><span><b>' + s[0] + '</b><small>' + s[1] + '</small></span></li>'; }).join('') + '</ol></section>';
    h += '<section class="cp-cols">' + COLS.map(function (c) { return '<div><b>' + c[0] + '</b><p>' + c[1] + '</p></div>'; }).join('') + '</section>';
    if (st.user.minor) h += '<p class="cp-gate">你之前提過自己未滿 18 歲，情侶空間和戀愛內容先暫停了。如果你已經成年，可以到「設定」重新確認。</p>';
    else {
      if (st.hopefuls.length) {
        h += '<h2 class="cp-h">誰可能會邀請你</h2><ul class="cp-list">' + st.hopefuls.map(function (x) {
          return '<li>' + av({ avatar: x.avatar, ring: 'transparent', bg: '' }, x.name, 40) + '<span><b>' + esc(x.name) + '</b><small>' + (x.need ? '現在是「' + esc(x.stageName) + '」，走到「戀人」時，TA 可能會邀請你' : '你們已經是「' + esc(x.stageName) + '」了，TA 也許很快就會開口') + '</small></span></li>';
        }).join('') + '</ul>';
      }
      h += '<p class="cp-gate">只有戀愛路線、已成年的角色，和你走到「戀人」之後，才可能邀請你。家人、情誼路線的角色不會邀請。</p>';
    }
    if (st.paused.length) h += '<p class="cp-gate">' + st.paused.map(function (p) { return '和' + esc(p.name); }).join('、') + '的情侶空間暫停中：現在不符合戀愛向的條件。回憶都還在，條件回來就會打開。</p>';
    return h;
  }
  var TABS = [['us', '我們'], ['mem', '回憶'], ['deco', '布置'], ['av', '情頭']];
  function spaceHTML(sp) {
    var st = S.st, h = '';
    if (!TABS.some(function (t) { return t[0] === S.tab; })) S.tab = 'us';
    if (S.tab === 'us' && S.sub && US.has(S.sub)) return US.sub(sp);
    if (st.spaces.length > 1) h += '<nav class="cp-sw wk-cap-soft" aria-label="切換空間" data-wk-capsule="cp-sw">' + st.spaces.map(function (x) { return '<button type="button" data-a="space" data-id="' + esc(x.characterId) + '" aria-pressed="' + (x.characterId === sp.characterId) + '">' + photo(x.avatar, x.name) + '<span>' + esc(x.name) + '</span></button>'; }).join('') + '</nav>';
    h += '<section class="cp-pair">' + pair(sp.avatars.space, 78, sp) + '<h1>' + esc(sp.name) + '<em>&amp;</em>' + esc(st.user.name) + '</h1><button type="button" class="cp-days" data-a="us-go" data-t="dates" aria-label="在一起的第 ' + sp.days + ' 天，' + ymd(sp.dates ? sp.dates.start : sp.since) + ' 起。看日子與紀念日">在一起的第 <b class="wk-num">' + sp.days + '</b> 天<span class="wk-num">' + ymd(sp.dates ? sp.dates.start : sp.since) + ' 起</span></button></section>';
    var more = st.invites.filter(function (v) { return v.characterId !== sp.characterId; });
    if (more.length) h += more.map(inviteHTML).join('');
    h += '<nav class="cp-tabs" role="tablist" aria-label="情侶空間分頁" data-wk-capsule="cp-tabs">' + TABS.map(function (t) { return '<button type="button" role="tab" data-a="tab" data-t="' + t[0] + '" aria-selected="' + (S.tab === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</nav>';
    h += '<div class="cp-pane" role="tabpanel">' + (S.tab === 'deco' ? decoHTML(sp) : S.tab === 'av' ? avTabHTML(sp) : S.tab === 'mem' ? memHTML(sp) : US.hub(sp)) + '</div>';
    return h;
  }
  // ----- 回憶 -----
  function byLine(m, sp) {
    var who = m.author === 'char' ? esc(sp.name) + ' 寫的' : '你寫的', ed = m.editedBy ? (m.editedBy === 'char' ? esc(sp.name) + ' 改過' : '你改過') : '';
    return '<span class="cp-by ' + (m.author === 'char' ? 'ta' : 'me') + '">' + who + '</span>' + (ed ? '<span class="cp-ed">' + ed + '</span>' : '') + (m.pinned ? '<span class="cp-pinned">' + svg(IC.pin) + '置頂</span>' : '');
  }
  function memHTML(sp) {
    var ms = sp.memories || [], h = '<div class="cp-acts"><button type="button" class="cp-btn" data-a="mem-new">' + svg(IC.plus) + '<span class="lb">寫一則回憶</span></button><button type="button" class="cp-ghost" data-a="mem-collect"' + (S.busy === 'collect' ? ' aria-disabled="true"' : '') + ' aria-label="請' + esc(sp.name) + '從最近的聊天整理回憶">' + svg(IC.spark) + '<span class="lb">' + (S.busy === 'collect' ? esc(sp.name) + '在翻聊天…' : '請' + esc(sp.name) + '整理聊天') + '</span></button></div>';
    if (!ms.length) return h + '<div class="cp-empty"><b>還沒有回憶</b><p>寫下第一則，或請 ' + esc(sp.name) + ' 從最近的聊天裡挑幾個瞬間。</p></div>';
    return h + '<ol class="cp-tl">' + ms.map(function (m) {
      var d = md(m.date);
      return '<li class="cp-m' + (m.pinned ? ' pin' : '') + '"><time datetime="' + esc(m.date) + '"><b class="wk-num">' + d[0] + '</b><small class="wk-num">' + d[1] + '</small></time><i class="cp-dot" title="' + esc(ART.moodName(m.mood)) + '">' + ART.mood(m.mood) + '</i>' +
        '<button type="button" class="cp-mc" data-a="mem-open" data-id="' + esc(m.id) + '"><h3>' + esc(m.title) + '</h3>' + (m.text ? '<p>' + esc(m.text) + '</p>' : '') + (m.photo ? '<span class="cp-mph" data-img="' + esc(m.photo) + '" role="img" aria-label="照片"></span>' : '') + '<footer>' + byLine(m, sp) + '</footer></button></li>';
    }).join('') + '</ol>';
  }
  // ----- 布置 -----
  var THEMES = [['room', '奶油房間'], ['night', '夜空窗邊'], ['cork', '軟木板']];
  var RAR = { 1: '', 2: '稀有', 3: '珍藏' };
  function boardItems(sp) { return S.edit && S.work ? S.work.items : sp.board.items || []; }
  function boardTheme(sp) { return S.edit && S.work ? S.work.theme : sp.board.theme || 'room'; }
  function stHTML(it, edit) {
    var s = catStk(it.id), sty = 'left:' + (it.x * 100).toFixed(2) + '%;top:' + (it.y * 100).toFixed(2) + '%;z-index:' + (it.z || 1) + ';--s:' + it.s + ';--r:' + it.r + 'deg';
    return edit ? '<button type="button" class="cp-st' + (S.sel === it.k ? ' sel' : '') + '" data-k="' + esc(it.k) + '" style="' + sty + '" aria-label="' + esc(s.n) + '，拖曳可以移動" aria-pressed="' + (S.sel === it.k) + '">' + ART.sticker(it.id) + '</button>'
      : '<span class="cp-st" style="' + sty + '" role="img" aria-label="' + esc(s.n) + '">' + ART.sticker(it.id) + '</span>';
  }
  function decoHTML(sp) {
    var st = S.st, items = boardItems(sp), th = boardTheme(sp), dr = sp.draw, left = dr.free + dr.bonus, owned = {}, h = '';
    sp.stickers.forEach(function (o) { owned[o.id] = o; });
    if (!S.edit && sp.board.note) h += '<div class="cp-note">' + av({ avatar: sp.avatar, ring: 'transparent' }, sp.name, 30) + '<p><b>' + esc(sp.name) + '</b>' + esc(sp.board.note) + '</p></div>';
    h += '<div class="cp-deck"><div class="cp-board-w"><div class="cp-board t-' + esc(th) + (S.edit ? ' editing' : '') + '" id="cpboard" data-no-press>' + ART.room(th) + items.map(function (it) { return stHTML(it, S.edit); }).join('') + '</div>';
    if (S.edit) {
      var sel = S.work && S.work.items.filter(function (x) { return x.k === S.sel; })[0];
      h += '<div class="cp-tools" role="toolbar" aria-label="調整選到的貼紙">' + (sel ? [['smaller', IC.minus, '縮小'], ['bigger', IC.plus, '放大'], ['rotl', IC.rotL, '往左轉'], ['rotr', IC.rotR, '往右轉'], ['front', IC.front, '移到最前面'], ['remove', IC.trash, '拿掉']].map(function (b) { return '<button type="button" class="cp-tool" data-a="st-' + b[0] + '" aria-label="' + b[2] + '">' + svg(b[1]) + '</button>'; }).join('') : '<span class="cp-fine">點一下貼紙選它，按住拖曳可以移動；下面的貼紙點一下會放進房間。</span>') + '</div>';
      h += '<div class="cp-row2"><button type="button" class="cp-btn" data-a="edit-save">完成</button><button type="button" class="cp-ghost" data-a="edit-cancel">取消</button></div>';
    } else {
      h += '<div class="cp-acts"><button type="button" class="cp-btn full" data-a="draw" aria-label="抽貼紙，今天還有 ' + left + ' 次">' + svg(IC.gift) + '<span class="lb">抽貼紙</span><em class="wk-num">' + left + '</em></button>' +
        '<button type="button" class="cp-ghost" data-a="deco"' + (S.busy === 'deco' ? ' aria-disabled="true"' : '') + '>' + svg(IC.spark) + '<span class="lb">' + (S.busy === 'deco' ? esc(sp.name) + '在擺…' : '請' + esc(sp.name) + '重新布置') + '</span></button>' +
        '<button type="button" class="cp-ghost" data-a="edit">' + svg(IC.move) + '<span class="lb">自己調整</span></button></div>';
    }
    h += '</div><div class="cp-side">';
    h += '<div class="cp-chips wk-cap-soft" role="group" aria-label="房間樣式" data-wk-capsule="cp-theme">' + THEMES.map(function (t) { return '<button type="button" data-a="theme" data-t="' + t[0] + '" aria-pressed="' + (th === t[0]) + '">' + t[1] + '</button>'; }).join('') + '</div>';
    if (sp.charDraw && !S.edit) h += '<p class="cp-today">' + av({ avatar: sp.avatar, ring: 'transparent' }, sp.name, 22) + '<span>' + esc(sp.name) + ' 今天也抽了一張：<b>' + esc(catStk(sp.charDraw.id).n) + '</b>' + (sp.charDraw.isNew ? '（新的）' : '') + '</span></p>';
    var n = sp.stickers.length;
    h += '<h2 class="cp-h">收藏的貼紙 <small class="wk-num">' + n + ' / ' + st.catalog.stickers.length + '</small></h2><div class="cp-stks">' + st.catalog.stickers.map(function (s) {
      var o = owned[s.id];
      if (!o) return '<span class="cp-stk lock" role="img" aria-label="還沒抽到"><span class="art">' + ART.sticker(s.id) + '</span><small>？</small></span>';
      var used = items.filter(function (x) { return x.id === s.id; }).length;
      return (S.edit ? '<button type="button" class="cp-stk" data-a="st-add" data-id="' + esc(s.id) + '"' + (used >= o.n ? ' aria-disabled="true"' : '') + ' aria-label="' + esc(s.n) + '，放進房間（還有 ' + Math.max(0, o.n - used) + ' 張）">' : '<span class="cp-stk">') +
        '<span class="art">' + ART.sticker(s.id) + '</span><small>' + esc(s.n) + (o.n > 1 ? ' ×' + o.n : '') + '</small>' + (s.r > 1 ? '<i class="r' + s.r + '">' + RAR[s.r] + '</i>' : '') + (S.edit ? '</button>' : '</span>');
    }).join('') + '</div>';
    h += '<p class="cp-fine">每天免費抽一次；存一則回憶（一天最多兩次）、今天和 ' + esc(sp.name) + ' 聊過天，會各多一次。抽不完的會留著（最多 9 次）。不能用錢買。</p></div></div>';
    return h;
  }
  // ----- 情頭 -----
  function avTabHTML(sp) {
    var st = S.st, a = sp.avatars, h = '';
    if (a.note) h += '<div class="cp-note">' + av({ avatar: sp.avatar, ring: 'transparent' }, sp.name, 30) + '<p><b>' + esc(sp.name) + '</b>' + esc(a.note) + '</p></div>';
    h += '<div class="cp-slots" role="radiogroup" aria-label="要換哪一個">' + [['space', '空間頭像', '只有你們兩個看得到'], ['forum', '論壇情頭', esc(sp.name) + ' 在論壇發文時，大家看得到']].map(function (s) {
      var o = a[s[0]];
      if (!o) return '';
      return '<button type="button" class="cp-slot" role="radio" data-a="slot" data-s="' + s[0] + '" aria-checked="' + (S.slot === s[0]) + '"><header><b>' + s[1] + '</b><small>' + s[2] + '</small></header>' + pair(o, 60, sp) +
        '<p><b>' + esc(o.name) + '</b>' + (o.by === 'user' ? '你換的' : esc(sp.name) + ' 挑的') + (o.swap ? '・對調' : '') + '</p></button>';
    }).join('') + '</div>';
    h += '<div class="cp-acts"><button type="button" class="cp-ghost" data-a="swap">' + svg(IC.swap) + '<span class="lb">兩邊對調</span></button><button type="button" class="cp-ghost" data-a="pick"' + (S.busy === 'pick' ? ' aria-disabled="true"' : '') + '>' + svg(IC.spark) + '<span class="lb">' + (S.busy === 'pick' ? esc(sp.name) + '在挑…' : '請' + esc(sp.name) + '再挑一次') + '</span></button></div>';
    var cur = a[S.slot] || {};
    h += '<h2 class="cp-h">換一組<small>' + (S.slot === 'space' ? '空間頭像' : '論壇情頭') + '</small></h2><div class="cp-sets">' + st.catalog.sets.map(function (set) {
      var own = sp.sets.indexOf(set.id) >= 0;
      if (!own) return '<div class="cp-set lock"><span class="cp-lockic">' + svg(IC.lock) + '</span><b>' + esc(set.n) + '</b><small>抽貼紙時有機會抽到</small></div>';
      return '<button type="button" class="cp-set" data-a="set" data-id="' + esc(set.id) + '" aria-pressed="' + (cur.set === set.id) + '">' + setPair(set, sp, 40, cur.set === set.id && cur.swap) + '<b>' + esc(set.n) + '</b><small>' + esc(set.d) + '</small>' + (sp.gift === set.id ? '<em class="cp-gift">' + esc(sp.name) + '送的</em>' : '') + '</button>';
    }).join('') + '</div>';
    return h;
  }

  // ---------- 抽屜 ----------
  var lastFocus = null;
  function openSheet(html) {
    lastFocus = document.activeElement;
    sheet.innerHTML = '<div class="cp-grab" aria-hidden="true"></div>' + html;
    sheet.hidden = false; scrim.hidden = false;
    paintImgs();
    requestAnimationFrame(function () { sheet.classList.add('on'); scrim.classList.add('on'); var f = sheet.querySelector('[autofocus], h2'); if (f) { if (!f.hasAttribute('tabindex') && f.tagName === 'H2') f.setAttribute('tabindex', '-1'); try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } } });
  }
  function closeSheet() {
    if (sheet.hidden) return;
    sheet.classList.remove('on'); scrim.classList.remove('on');
    setTimeout(function () { sheet.hidden = true; scrim.hidden = true; sheet.innerHTML = ''; }, 240);
    try { if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  scrim.addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeSheet(); });

  // ----- 接受邀請 -----
  function findInv(id) { var a = (S.st && S.st.invites) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function acceptSheet(v) {
    var adult = S.st.user.adult;
    openSheet('<h2 id="cpsh-t">接受 ' + esc(v.name) + ' 的邀請</h2>' +
      '<div class="cp-sh-duo">' + pair({ char: { avatar: v.avatar, ring: '#E2A98F', bg: '#FBEDE6' }, me: { avatar: S.st.user.avatar, ring: '#E2A98F', bg: '#FBEDE6' } }, 64, { name: v.name }) + '</div>' +
      '<blockquote class="cp-quote">' + esc(v.line) + '</blockquote>' +
      (adult ? '' : '<label class="cp-chk"><input type="checkbox" id="cpadult"><span><b>我已滿 18 歲</b><small>情侶空間是給成年人的；這個確認和 App 開場的 18 歲確認是同一個，之後不用再勾。</small></span></label>') +
      '<button type="button" class="cp-btn wide" data-a="accept-go" data-id="' + esc(v.id) + '"' + (adult ? '' : ' aria-disabled="true"') + '>接受，一起開始</button>' +
      '<button type="button" class="cp-ghost wide" data-a="close">先不要</button>');
    var cb = $('#cpadult', sheet);
    if (cb) cb.addEventListener('change', function () { var b = $('[data-a="accept-go"]', sheet); if (b) b.setAttribute('aria-disabled', String(!cb.checked)); });
  }
  function accept(id) {
    var cb = $('#cpadult', sheet);
    if (cb && !cb.checked) { toast('要先確認你已滿 18 歲'); return; }
    S.busy = 'accept';
    api('/api/couple/invites/' + encodeURIComponent(id) + '/accept', { method: 'POST', body: { adultConfirm: cb ? cb.checked : undefined } }).then(function (r) {
      closeSheet();
      S.cur = r.space.characterId; ss('cp.cur', S.cur); S.tab = 'us'; ss('cp.tab', 'us'); S.sub = ''; ss('cp.sub', '');
      toast('你們的情侶空間開好了');
      return load(false);
    }).catch(function (e) { toast(e.message || '沒有成功，等一下再試'); if (e.status === 404 || e.status === 403) { closeSheet(); load(false); } }).then(function () { S.busy = ''; });
  }
  function decline(id) {
    api('/api/couple/invites/' + encodeURIComponent(id) + '/decline', { method: 'POST', body: {} }).then(function () { toast('好，先不急'); load(false); }, function (e) { toast(e.message || '沒有成功'); });
  }
  // ----- 回憶 -----
  function findMem(id) { var sp = space(), a = (sp && sp.memories) || []; for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function memSheet(m) {
    var sp = space();
    openSheet('<p class="cp-sh-k">' + esc(m.date) + '・' + esc(ART.moodName(m.mood)) + '</p><h2 id="cpsh-t" class="cp-sh-title">' + esc(m.title) + '</h2>' +
      (m.photo ? '<span class="cp-sh-ph" data-img="' + esc(m.photo) + '" role="img" aria-label="照片"></span>' : '') + (m.text ? '<p class="cp-sh-text">' + esc(m.text) + '</p>' : '') +
      '<p class="cp-sh-by">' + byLine(m, sp) + '</p>' +
      '<div class="cp-row3"><button type="button" class="cp-ghost" data-a="mem-edit" data-id="' + esc(m.id) + '">' + svg(IC.edit) + '編輯</button><button type="button" class="cp-ghost" data-a="mem-pin" data-id="' + esc(m.id) + '">' + svg(IC.pin) + (m.pinned ? '取消置頂' : '置頂') + '</button><button type="button" class="cp-ghost danger" data-a="mem-del" data-id="' + esc(m.id) + '">' + svg(IC.trash) + '刪除</button></div>' +
      (m.author === 'char' ? '<button type="button" class="cp-ghost wide" data-a="mem-rewrite" data-id="' + esc(m.id) + '">' + svg(IC.spark) + '請 ' + esc(sp.name) + ' 改寫這一則</button>' : ''));
  }
  var draft = null;
  function today() { var d = new Date(); return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  function editSheet(m) {
    draft = m ? { id: m.id, title: m.title, text: m.text, date: m.date, mood: m.mood || 'heart', photo: m.photo || '' } : { id: '', title: '', text: '', date: today(), mood: 'heart', photo: '' };
    openSheet('<h2 id="cpsh-t">' + (m ? '編輯回憶' : '寫一則回憶') + '</h2>' +
      '<label class="cp-f"><span>標題</span><input class="cp-in" id="cpm-title" maxlength="30" placeholder="例：第一次一起看海" value="' + esc(draft.title) + '"></label>' +
      '<label class="cp-f"><span>日期</span><input class="cp-in" id="cpm-date" type="date" value="' + esc(draft.date) + '"></label>' +
      '<label class="cp-f"><span>想記下的事</span><textarea class="cp-in cp-ta" id="cpm-text" maxlength="600" placeholder="那天發生了什麼、你的心情">' + esc(draft.text) + '</textarea></label>' +
      '<div class="cp-f"><span>心情</span><div class="cp-moods" role="radiogroup" aria-label="心情">' + ART.moods.map(function (k) { return '<button type="button" role="radio" data-a="mood" data-k="' + k + '" aria-checked="' + (draft.mood === k) + '" aria-label="' + ART.moodName(k) + '">' + ART.mood(k) + '<small>' + ART.moodName(k) + '</small></button>'; }).join('') + '</div></div>' +
      '<div class="cp-f"><span>照片<em>可以不附</em></span><div class="cp-photo" id="cpm-ph">' + photoField() + '</div></div>' +
      '<button type="button" class="cp-btn wide" data-a="mem-save">存起來</button>');
  }
  function photoField() {
    return (draft.photo ? '<span class="cp-thumb" data-img="' + esc(draft.photo) + '"><button type="button" data-a="ph-del" aria-label="拿掉照片">' + svg(IC.x) + '</button></span>' : '') +
      '<label class="cp-pick">' + svg(IC.photo) + (draft.photo ? '換一張' : '選一張照片') + '<input type="file" id="cpm-file" accept="image/*"></label>';
  }
  function readDraft() {
    var t = $('#cpm-title', sheet), d = $('#cpm-date', sheet), x = $('#cpm-text', sheet);
    if (t) draft.title = t.value; if (d) draft.date = d.value; if (x) draft.text = x.value;
  }
  function saveMem() {
    readDraft();
    var sp = space();
    if (!draft.title.trim() && !draft.text.trim()) { toast('寫一點什麼再存'); return; }
    var body = { title: draft.title.trim(), text: draft.text.trim(), date: draft.date, mood: draft.mood, photo: draft.photo || null };
    var pr = draft.id ? api('/api/couple/' + encodeURIComponent(sp.characterId) + '/memories/' + encodeURIComponent(draft.id), { method: 'PUT', body: body }) : api('/api/couple/' + encodeURIComponent(sp.characterId) + '/memories', { method: 'POST', body: body });
    pr.then(function () { closeSheet(); toast(draft.id ? '改好了' : '存進相簿了'); load(false); }, function (e) { toast(e.message || '沒有存成功'); });
  }
  // ---------- 布置：自己調整 ----------
  function workItem() { if (!S.work) return null; for (var i = 0; i < S.work.items.length; i++) if (S.work.items[i].k === S.sel) return S.work.items[i]; return null; }
  function stEl(k) { var b = document.getElementById('cpboard'); return b ? b.querySelector('.cp-st[data-k="' + (window.CSS && CSS.escape ? CSS.escape(k) : k) + '"]') : null; }
  function paintSt(it) { var el = stEl(it.k); if (!el) return; el.style.left = (it.x * 100).toFixed(2) + '%'; el.style.top = (it.y * 100).toFixed(2) + '%'; el.style.zIndex = it.z; el.style.setProperty('--s', it.s); el.style.setProperty('--r', it.r + 'deg'); }
  function bindBoard() {
    var b = document.getElementById('cpboard');
    if (!b || !S.edit) return;
    var drag = null;
    b.addEventListener('pointerdown', function (e) {
      var el = e.target.closest && e.target.closest('.cp-st');
      if (!el) { if (S.sel) { S.sel = ''; render(); } return; }
      var k = el.getAttribute('data-k'), it = null;
      S.work.items.forEach(function (x) { if (x.k === k) it = x; });
      if (!it) return;
      if (S.sel !== k) { S.sel = k; $$('.cp-st', b).forEach(function (x) { var on = x.getAttribute('data-k') === k; x.classList.toggle('sel', on); x.setAttribute('aria-pressed', String(on)); }); refreshTools(); }
      var r = b.getBoundingClientRect();
      drag = { id: e.pointerId, it: it, el: el, r: r, ox: e.clientX, oy: e.clientY, x0: it.x, y0: it.y, moved: false };
      try { el.setPointerCapture(e.pointerId); } catch (er) { /* 略過 */ }
      e.preventDefault();
    });
    b.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.id) return;
      var dx = (e.clientX - drag.ox) / drag.r.width, dy = (e.clientY - drag.oy) / drag.r.height;
      if (!drag.moved && Math.abs(dx * drag.r.width) + Math.abs(dy * drag.r.height) < 4) return;
      drag.moved = true;
      drag.it.x = Math.max(0.02, Math.min(0.98, drag.x0 + dx)); drag.it.y = Math.max(0.02, Math.min(0.98, drag.y0 + dy));
      paintSt(drag.it);
    });
    function end(e) { if (drag && (!e || e.pointerId === drag.id)) drag = null; }
    b.addEventListener('pointerup', end); b.addEventListener('pointercancel', end);
    // 鍵盤：選到的貼紙用方向鍵移動
    b.addEventListener('keydown', function (e) {
      var it = workItem(), m = { ArrowLeft: [-0.02, 0], ArrowRight: [0.02, 0], ArrowUp: [0, -0.02], ArrowDown: [0, 0.02] }[e.key];
      if (!it || !m) return;
      e.preventDefault(); it.x = Math.max(0.02, Math.min(0.98, it.x + m[0])); it.y = Math.max(0.02, Math.min(0.98, it.y + m[1])); paintSt(it);
    });
  }
  function refreshTools() {
    var sp = space(), tools = $('.cp-tools');
    if (!tools || !sp) return;
    var tmp = document.createElement('div'); tmp.innerHTML = decoHTML(sp);
    var nt = $('.cp-tools', tmp); if (nt) tools.innerHTML = nt.innerHTML;
  }
  function stOp(op) {
    var it = workItem();
    if (!it) return;
    if (op === 'smaller') it.s = Math.max(0.5, +(it.s - 0.12).toFixed(2));
    else if (op === 'bigger') it.s = Math.min(2, +(it.s + 0.12).toFixed(2));
    else if (op === 'rotl') it.r = Math.max(-45, it.r - 8);
    else if (op === 'rotr') it.r = Math.min(45, it.r + 8);
    else if (op === 'front') it.z = S.work.items.reduce(function (m, x) { return Math.max(m, x.z || 0); }, 0) + 1;
    else if (op === 'remove') { S.work.items = S.work.items.filter(function (x) { return x.k !== it.k; }); S.sel = ''; render(); return; }
    paintSt(it);
  }
  function addSticker(id) {
    var sp = space(), o = sp.stickers.filter(function (x) { return x.id === id; })[0], used = S.work.items.filter(function (x) { return x.id === id; }).length;
    if (!o || used >= o.n) { toast('這張已經都放進房間了'); return; }
    if (S.work.items.length >= 40) { toast('房間已經放滿了'); return; }
    var k = 'st_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), z = S.work.items.reduce(function (m, x) { return Math.max(m, x.z || 0); }, 0) + 1;
    S.work.items.push({ k: k, id: id, x: 0.5 + (Math.random() - 0.5) * 0.2, y: 0.45 + (Math.random() - 0.5) * 0.2, s: 1, r: 0, z: z });
    S.sel = k; render();
  }
  // ---------- 抽貼紙 ----------
  function drawSheet(got) {
    var sp = space(), dr = sp.draw, left = dr.free + dr.bonus, res = '';
    if (got) {
      if (got.kind === 'set') {
        var set = catSet(got.id);
        res = '<div class="cp-got set"><span class="cp-got-duo">' + (set ? setPair(set, sp, 60) : '') + '</span><b>抽到情頭套組「' + esc(set ? set.n : got.id) + '」</b><small>到「情頭」就可以換上</small><em>新的！</em></div>';
      } else {
        var s = catStk(got.id);
        res = '<div class="cp-got r' + s.r + '"><span class="big">' + ART.sticker(got.id) + '</span><b>' + esc(s.n) + '</b><small>' + (s.r > 1 ? RAR[s.r] + '・' : '') + '「' + esc(S.st.catalog.series[s.s] || '') + '」系列</small>' + (got.isNew ? '<em>新的！</em>' : '<em class="dup">又抽到一張</em>') + '</div>';
      }
    }
    openSheet('<h2 id="cpsh-t">抽一張貼紙</h2>' + (res || '<div class="cp-mach" aria-hidden="true"><span class="dome"><i class="c1"></i><i class="c2"></i><i class="c3"></i><i class="c4"></i></span><span class="base"><i></i></span></div>') +
      '<p class="cp-sh-left">今天還可以抽 <b class="wk-num">' + left + '</b> 次</p>' +
      (left > 0 ? '<button type="button" class="cp-btn wide" data-a="draw-go">' + (got ? '再抽一次' : '抽一次') + '</button>' : '<p class="cp-fine center">今天的次數用完了：存一則回憶、或和 ' + esc(sp.name) + ' 聊聊天，就會多一次。</p>') +
      (got ? '<button type="button" class="cp-ghost wide" data-a="close">好</button>' : '<p class="cp-fine center">每天免費一次；存回憶、和 TA 聊天會多一次。不能用錢買。</p>'));
  }
  function drawGo() {
    var sp = space(), mach = $('.cp-mach', sheet);
    if (S.busy === 'draw') return;
    S.busy = 'draw';
    if (mach) mach.classList.add('spin');
    var t0 = Date.now();
    api('/api/couple/' + encodeURIComponent(sp.characterId) + '/draw', { method: 'POST', body: {} }).then(function (r) {
      var wait = Math.max(0, 700 - (Date.now() - t0));
      setTimeout(function () {
        sp.draw = r.draw; sp.stickers = r.stickers; sp.sets = r.sets;
        S.busy = ''; drawSheet(r.got); render();
      }, wait);
    }, function (e) { S.busy = ''; if (mach) mach.classList.remove('spin'); toast(e.message || '沒有抽成功'); });
  }

  // ---------- 情頭合成：一邊一張 256 方圖，上傳後存回後端（論壇讀 GET /api/couple 的 image） ----------
  function loadImg(src) { return new Promise(function (res, rej) { var im = new Image(); im.onload = function () { res(im); }; im.onerror = rej; im.src = src; }); }
  function avatarSrc(url) {
    if (!url) return Promise.resolve(null);
    if (/^\/uploads\//.test(url)) return Promise.resolve(hostFetch(url)).then(function (r) { if (!r.ok) throw new Error('x'); return r.blob(); }).then(function (b) { return URL.createObjectURL(b); });
    return Promise.resolve(/^(\/|data:|blob:)/.test(url) || url.indexOf(location.origin) === 0 ? url : null);   // 別的網域的圖會弄髒畫布，不合成
  }
  function compose(side, name) {
    var N = 256, cv = document.createElement('canvas'); cv.width = N; cv.height = N;
    var g = cv.getContext('2d'), h = side.hole, k = 1, ox = 0, oy = 0, cx = N / 2, cy = N / 2, r = N / 2 - 16;
    if (side.frame && h) { k = N / Math.max(h.w, h.h); ox = (N - h.w * k) / 2; oy = (N - h.h * k) / 2; cx = ox + h.cx * k; cy = oy + h.cy * k; r = h.r * k; }
    var markSrc = side.mark ? 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(ART.mark(side.mark).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" ')) : '';
    return Promise.all([avatarSrc(side.avatar).then(function (u) { return u ? loadImg(u) : null; }).catch(function () { return null; }), side.frame ? loadImg(String(side.frame).replace(/^os\//, '')) : null, markSrc ? loadImg(markSrc).catch(function () { return null; }) : null]).then(function (ims) {
      var im = ims[0], fi = ims[1], mk = ims[2];
      if (!side.frame) { g.fillStyle = side.bg || '#FBEDE6'; g.beginPath(); g.arc(cx, cy, N / 2 - 4, 0, Math.PI * 2); g.fill(); }
      g.save(); g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
      if (im) { var s = Math.max(2 * r / im.naturalWidth, 2 * r / im.naturalHeight); g.drawImage(im, cx - im.naturalWidth * s / 2, cy - im.naturalHeight * s / 2, im.naturalWidth * s, im.naturalHeight * s); }
      else { g.fillStyle = side.bg || '#F3E3DA'; g.fillRect(cx - r, cy - r, 2 * r, 2 * r); g.fillStyle = '#6B4A3F'; g.font = '600 ' + Math.round(r * 0.9) + 'px serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(name || '·').charAt(0), cx, cy + 2); }
      g.restore();
      if (fi) g.drawImage(fi, ox, oy, h.w * k, h.h * k);
      else { g.lineWidth = 9; g.strokeStyle = side.ring || '#E2A98F'; g.beginPath(); g.arc(cx, cy, r + 4, 0, Math.PI * 2); g.stroke(); if (mk) g.drawImage(mk, N - 84, N - 84, 72, 72); }
      return new Promise(function (res) {
        try { cv.toBlob(function (b) { res(b && b.size > 0 ? b : null); }, 'image/webp', 0.9); } catch (e) { res(null); }   // 弄髒的畫布會丟錯：不合成
      });
    });
  }
  function sigOf(o, sp) { return [o.set, o.swap ? 1 : 0, sp.avatar || '', S.st.user.avatar || ''].join('|'); }
  function syncImages() {
    var sp = space();
    if (!sp || !W || !W.live) return;
    ['space', 'forum'].forEach(function (slot) {
      var o = sp.avatars[slot];
      if (!o) return;
      var sig = sigOf(o, sp);
      if (o.sig === sig || S.synced[slot + sig]) return;
      S.synced[slot + sig] = 1;
      Promise.all([compose(o.char, sp.name), compose(o.me, S.st.user.name)]).then(function (bs) {
        if (!bs[0] || !bs[1]) return null;
        var ext = /webp/.test(bs[0].type) ? 'webp' : 'png';
        return Promise.all([upload(bs[0], 'couple-ta.' + ext), upload(bs[1], 'couple-me.' + ext)]).then(function (us) {
          return api('/api/couple/' + encodeURIComponent(sp.characterId) + '/avatars', { method: 'PUT', body: { slot: slot, img: { char: us[0], me: us[1], sig: sig } } });
        });
      }).catch(function (e) { console.warn('[couple] 情頭合成', e && e.message); });
    });
  }

  // ---------- 「我們」分頁（couple-us.js） ----------
  var titleEl = $('.cp-tt b');
  var US = window.CoupleUs({ S: S, W: W, ART: ART, IC: IC, esc: esc, svg: svg, api: api, toast: toast, ss: ss, sheet: sheet, view: view, openSheet: openSheet, closeSheet: closeSheet, load: load, render: render });

  // ---------- 點擊 ----------
  root.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-a]');
    if (!b || !root.contains(b)) return;
    if (b.getAttribute('aria-disabled') === 'true' && b.getAttribute('data-a') !== 'accept-go') return;
    var a = b.getAttribute('data-a'), id = b.getAttribute('data-id') || '', sp = space();
    if (a === 'back') { if (S.edit) { S.edit = false; S.work = null; S.sel = ''; render(); return; } if (sp && S.tab === 'us' && S.sub) { US.go(''); return; } if (W && W.back) W.back(); else history.back(); return; }
    if (a === 'retry') { S.err = ''; render(); load(true); return; }
    if (a === 'close') { closeSheet(); return; }
    if (a === 'menu') {
      if (!sp) return;
      openSheet('<h2 id="cpsh-t">離開和 ' + esc(sp.name) + ' 的情侶空間？</h2><p class="cp-sh-text">空間會關起來，30 天內 ' + esc(sp.name) + ' 不會再邀請你。</p>' +
        '<div class="cp-radios" role="radiogroup" aria-label="回憶要怎麼處理"><label class="cp-radio"><input type="radio" name="cpkeep" value="1" checked><span><b>保留回憶</b><small>之後重新打開空間時，回憶都還在</small></span></label>' +
        '<label class="cp-radio"><input type="radio" name="cpkeep" value="0"><span><b>一起刪掉</b><small>回憶、貼紙、布置、情頭都刪除，不能復原</small></span></label></div>' +
        '<button type="button" class="cp-danger wide" data-a="leave-go">離開情侶空間</button><button type="button" class="cp-ghost wide" data-a="close">取消</button>');
      return;
    }
    if (a === 'leave-go') {
      var keep = ($('input[name="cpkeep"]:checked', sheet) || {}).value !== '0';
      api('/api/couple/' + encodeURIComponent(sp.characterId) + '/close', { method: 'POST', body: { confirm: true, keepMemories: keep } }).then(function () { closeSheet(); toast(keep ? '空間關起來了，回憶都留著' : '空間和回憶都刪掉了'); S.cur = ''; ss('cp.cur', ''); load(false); }, function (er) { toast(er.message || '沒有成功'); });
      return;
    }
    if (a === 'accept') { var v = findInv(id); if (v) acceptSheet(v); return; }
    if (a === 'accept-go') { accept(id); return; }
    if (a === 'decline') { decline(id); return; }
    if (a === 'space') { S.cur = id; ss('cp.cur', id); S.edit = false; S.work = null; view.scrollTop = 0; render(); syncImages(); return; }
    if (a === 'tab') { if (S.edit) { toast('先按「完成」或「取消」'); return; } S.tab = b.getAttribute('data-t'); ss('cp.tab', S.tab); S.sub = ''; ss('cp.sub', ''); render(); return; }
    if (!sp) return;
    if (a.indexOf('us-') === 0) { if (a === 'us-go' && S.tab !== 'us') { S.tab = 'us'; ss('cp.tab', 'us'); } US.click(a, b, sp); return; }
    var base = '/api/couple/' + encodeURIComponent(sp.characterId);
    if (a === 'mem-new') { editSheet(null); return; }
    if (a === 'mem-open') { var m = findMem(id); if (m) memSheet(m); return; }
    if (a === 'mem-edit') { var m2 = findMem(id); if (m2) editSheet(m2); return; }
    if (a === 'mem-pin') { var m3 = findMem(id); if (m3) api(base + '/memories/' + encodeURIComponent(id), { method: 'PUT', body: { pinned: !m3.pinned } }).then(function () { closeSheet(); toast(m3.pinned ? '取消置頂了' : '置頂了'); load(false); }, function (er) { toast(er.message); }); return; }
    if (a === 'mem-del') {
      if (b.getAttribute('data-sure') !== '1') { b.setAttribute('data-sure', '1'); b.lastChild.textContent = '確定刪除？'; return; }
      api(base + '/memories/' + encodeURIComponent(id), { method: 'DELETE' }).then(function () { closeSheet(); toast('刪掉了'); load(false); }, function (er) { toast(er.message); });
      return;
    }
    if (a === 'mem-rewrite') {
      b.setAttribute('aria-disabled', 'true'); b.lastChild.textContent = sp.name + ' 在改…';
      api(base + '/memories/' + encodeURIComponent(id) + '/rewrite', { method: 'POST', body: {} }).then(function (r) { toast(sp.name + ' 改好了'); load(false).then(function () { var m4 = findMem(id); if (m4) memSheet(m4); }); return r; }, function (er) { toast(er.message); b.removeAttribute('aria-disabled'); });
      return;
    }
    if (a === 'mem-collect') {
      S.busy = 'collect'; render();
      api(base + '/memories/collect', { method: 'POST', body: {} }).then(function (r) {
        S.busy = ''; toast(r.added && r.added.length ? sp.name + ' 存了 ' + r.added.length + ' 則新的回憶' : sp.name + ' 翻了翻最近的聊天，這次沒有挑到新的'); load(false);
      }, function (er) { S.busy = ''; render(); toast(er.message); });
      return;
    }
    if (a === 'mood') { if (draft) { draft.mood = b.getAttribute('data-k'); $$('[data-a="mood"]', sheet).forEach(function (x) { x.setAttribute('aria-checked', String(x === b)); }); } return; }
    if (a === 'ph-del') { readDraft(); draft.photo = ''; $('#cpm-ph', sheet).innerHTML = photoField(); return; }
    if (a === 'mem-save') { saveMem(); return; }
    if (a === 'draw') { drawSheet(null); return; }
    if (a === 'draw-go') { drawGo(); return; }
    if (a === 'deco') {
      S.busy = 'deco'; render();
      api(base + '/decorate', { method: 'POST', body: { theme: sp.board.theme } }).then(function (r) { S.busy = ''; sp.board = r.board; render(); toast(sp.name + ' 重新布置好了'); }, function (er) { S.busy = ''; render(); toast(er.message); });
      return;
    }
    if (a === 'edit') { S.edit = true; S.sel = ''; S.work = { theme: sp.board.theme || 'room', items: JSON.parse(JSON.stringify(sp.board.items || [])) }; render(); return; }
    if (a === 'edit-cancel') { S.edit = false; S.work = null; S.sel = ''; render(); return; }
    if (a === 'edit-save') {
      api(base + '/board', { method: 'PUT', body: S.work }).then(function (bd) { sp.board = bd; S.edit = false; S.work = null; S.sel = ''; render(); toast('房間存好了'); }, function (er) { toast(er.message); });
      return;
    }
    if (a === 'theme') {
      var th = b.getAttribute('data-t');
      if (S.edit) { S.work.theme = th; render(); return; }
      api(base + '/board', { method: 'PUT', body: { theme: th, items: sp.board.items } }).then(function (bd) { sp.board = bd; render(); }, function (er) { toast(er.message); });
      return;
    }
    if (/^st-/.test(a)) { if (a === 'st-add') addSticker(id); else stOp(a.slice(3)); return; }
    if (a === 'slot') { S.slot = b.getAttribute('data-s'); render(); return; }
    if (a === 'set' || a === 'swap') {
      var cur = sp.avatars[S.slot] || {}, body = a === 'set' ? { slot: S.slot, set: id, swap: id === cur.set ? !!cur.swap : false } : { slot: S.slot, swap: !cur.swap };
      api(base + '/avatars', { method: 'PUT', body: body }).then(function (r) { sp.avatars = r.avatars; render(); syncImages(); toast(a === 'swap' ? '兩邊對調了' : '換好了'); }, function (er) { toast(er.message); });
      return;
    }
    if (a === 'pick') {
      S.busy = 'pick'; render();
      api(base + '/avatars/pick', { method: 'POST', body: {} }).then(function (r) { S.busy = ''; sp.avatars = r.avatars; render(); syncImages(); toast(sp.name + ' 挑好了'); }, function (er) { S.busy = ''; render(); toast(er.message); });
      return;
    }
  });
  root.addEventListener('change', function (e) {
    if (e.target && e.target.id === 'cpm-file') {
      var f = e.target.files && e.target.files[0];
      if (!f) return;
      readDraft();
      var box = $('#cpm-ph', sheet); box.classList.add('busy');
      shrink(f, 1280).then(function (bl) { return upload(bl, 'memory.jpg'); }).then(function (u) { draft.photo = u; box.innerHTML = photoField(); paintImgs(); }, function (er) { toast(er.message || '上傳沒有成功'); }).then(function () { box.classList.remove('busy'); });
    }
  });

  // ---------- 開始 ----------
  if (W && W.on) W.on(function (ev) { if (ev && ev.type === 'refresh' && ev.scope === 'couple') reloadSoon(); });
  document.addEventListener('wos:shown', function () { load(true); });
  window.addEventListener('hashchange', function () { HASH_INV = (String(location.hash).match(/invite=([\w-]+)/) || [])[1] || ''; render(); });
  load(true);
})();
