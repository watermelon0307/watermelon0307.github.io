/* ANIMA 次元小窩：個人小窩主頁、自介卡工坊、次元展示櫃（谷子）、同好手帳、OC 角色圖鑑。
   2026-12-23 起小窩本身在 os/den/（nest-app.mjs 接手畫面）；這一支留著：主題引擎的家、舊的自介卡工坊、搬家前的資料、同好筆記的資料庫。
   這裡的資料存在這台裝置的 IndexedDB「anima」（kv：資料、img：圖片），可匯出／匯入 JSON 備份。
   私人筆記不會出現在任何分享出去的圖片裡。真實同好與角色（NPC）分開標示。 */
(function () {
  'use strict';
  var R = document.getElementById('anroot'), V = document.getElementById('view'), SH = document.getElementById('sheet'), SC = document.getElementById('scrim'), TO = document.getElementById('toast');
  var FILE = document.getElementById('file'), JSONF = document.getElementById('jsonFile');
  var AC = window.AnimaCards;
  var W = window.WOS || null;
  var AT = window.AnimaThemes, AL = window.AnimaLook;
  // 上次用的主題先套上（資料庫讀完之前就不會閃一下預設色）
  (function () {
    try {
      var c = JSON.parse(localStorage.getItem('anima.lookc') || 'null');
      if (!c || !c.v) return;
      Object.keys(c.v).forEach(function (k) { if (/^--[\w-]+$/.test(k)) R.style.setProperty(k, String(c.v[k])); });
      Object.keys(c.a || {}).forEach(function (k) { if (/^[a-z]+$/.test(k)) R.setAttribute('data-' + k, String(c.a[k])); });
      if (/^#[0-9a-fA-F]{6}$/.test(c.p || '')) document.body.style.background = c.p;
    } catch (e) {}
  })();

  // ---------- 小工具 ----------
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function uid(p) { return (p || 'x') + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function $(s, r) { return (r || R).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || R).querySelectorAll(s)); }
  var toastT = 0;
  function toast(msg) { TO.textContent = msg; TO.classList.add('on'); clearTimeout(toastT); toastT = setTimeout(function () { TO.classList.remove('on'); }, 2400); }
  function today() { var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
  function fmtDate(s) { if (!s) return ''; var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s); return m ? m[1] + ' 年 ' + (+m[2]) + ' 月 ' + (+m[3]) + ' 日' : s; }
  function fmtMD(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); return m ? (+m[2]) + ' 月 ' + (+m[3]) + ' 日' : (s || ''); }
  function daysSince(s) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return null; var t = new Date(+m[1], +m[2] - 1, +m[3]).getTime(); return Math.max(0, Math.floor((Date.now() - t) / 86400000)); }
  function money(n) { n = Number(n) || 0; return 'NT$ ' + Math.round(n).toLocaleString('zh-TW'); }
  function num(v, d) { var n = parseFloat(v); return isFinite(n) ? n : (d || 0); }
  function initial(s) { s = String(s || '').trim(); return s ? Array.from(s)[0] : '？'; }
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  var I = {
    plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    x: '<svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    edit: '<svg viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/></svg>',
    up: '<svg viewBox="0 0 24 24"><path d="M6 15l6-6 6 6"/></svg>',
    down: '<svg viewBox="0 0 24 24"><path d="M6 9l6 6 6-6"/></svg>',
    check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
    trash: '<svg viewBox="0 0 24 24"><path d="M5 7h14M9 7V4.5h6V7M7 7l1 13h8l1-13"/></svg>',
    lock: '<svg viewBox="0 0 24 24"><path d="M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>',
    img: '<svg viewBox="0 0 24 24"><path d="M4 5h16v14H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01"/></svg>',
    star: '<svg viewBox="0 0 24 24"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.8l-5.2 2.8 1-5.8-4.3-4.1 5.9-.8z"/></svg>',
    play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor"/></svg>',
    share: '<svg viewBox="0 0 24 24"><path d="M12 15V4M8 8l4-4 4 4M5 13v6h14v-6"/></svg>',
    person: '<svg viewBox="0 0 24 24"><path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0"/></svg>',
    box: '<svg viewBox="0 0 24 24"><path d="M4 8h16v12H4zM4 8l2-4h12l2 4M9 12h6"/></svg>',
    spark: '<svg viewBox="0 0 24 24"><path d="M12 3l2.4 5.2 5.6.6-4.2 3.8 1.2 5.6L12 15.4 7 18.2l1.2-5.6L4 8.8l5.6-.6z"/></svg>'
  };

  // ---------- 儲存（IndexedDB） ----------
  var dbp = null, dbOK = true;
  function idb() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('no idb')); return; }
      var rq = indexedDB.open('anima', 1);
      rq.onupgradeneeded = function () { var d = rq.result; if (!d.objectStoreNames.contains('kv')) d.createObjectStore('kv'); if (!d.objectStoreNames.contains('img')) d.createObjectStore('img'); };
      rq.onsuccess = function () { res(rq.result); };
      rq.onerror = function () { rej(rq.error); };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return idb().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(store, mode), rq = fn(t.objectStore(store));
        t.oncomplete = function () { res(rq && 'result' in rq ? rq.result : undefined); };
        t.onerror = function () { rej(t.error); };
        t.onabort = function () { rej(t.error); };
      });
    });
  }
  var kv = {
    get: function (k) { return tx('kv', 'readonly', function (s) { return s.get(k); }); },
    set: function (k, v) { return tx('kv', 'readwrite', function (s) { return s.put(v, k); }); }
  };
  var imgCache = {};
  var img = {
    put: function (id, url) { imgCache[id] = url; return tx('img', 'readwrite', function (s) { return s.put(url, id); }); },
    get: function (id) { if (!id) return Promise.resolve(''); if (imgCache[id]) return Promise.resolve(imgCache[id]); return tx('img', 'readonly', function (s) { return s.get(id); }).then(function (u) { if (u) imgCache[id] = u; return u || ''; }, function () { return ''; }); },
    del: function (id) { delete imgCache[id]; return tx('img', 'readwrite', function (s) { return s.delete(id); }).catch(function () {}); },
    all: function () { return tx('img', 'readonly', function (s) { return s.getAllKeys(); }); }
  };
  function ensure(ids) { return Promise.all(ids.filter(Boolean).map(img.get)); }

  // ---------- 資料 ----------
  var SECTIONS = [['card', '我的自介卡'], ['oshi', '推し'], ['music', '正在聽'], ['items', '收藏精選'], ['ocs', '我的 OC'], ['notice', '公告欄']];
  var CATS = ['吧唧', '立牌', '小卡', '色紙', '掛件', '玩偶', '海報', '其他'];
  var STATUS = ['已收藏', '願望清單', '預購中', '待到貨', '已交換', '已轉讓'];
  var RELS = ['同好', '互關', '網友', '現實朋友', '交換夥伴', '其他'];
  var S = {
    profile: { name: '', handle: '', bio: '', mbti: '', birthday: '', avatar: '', cover: '', tags: [], oshi: [], music: { title: '', artist: '' }, notice: '', homeCard: '', sections: SECTIONS.map(function (s) { return { id: s[0], on: true }; }) },
    cards: [], items: [], friends: [], ocs: [],
    look: AL.norm(null),
    prefs: { theme: 'mint', tab: 'home', view: 'grid', itemStatus: '', itemCat: '', friendFilter: 'all', q: '' }
  };
  var timers = {};
  var saved = function (key) { try { window.dispatchEvent(new CustomEvent('anima:save', { detail: key })); } catch (e) { /* 略過 */ } };
  function persist(key) {
    clearTimeout(timers[key]); saved(key);
    timers[key] = setTimeout(function () { kv.set(key, S[key]).catch(function () { if (dbOK) { dbOK = false; toast('沒有存到：這個瀏覽器不能使用本機儲存'); } }); }, 200);
  }
  var lookLoaded = false;
  function load() {
    return Promise.all(['profile', 'cards', 'items', 'friends', 'ocs', 'prefs', 'look'].map(function (k) {
      return kv.get(k).then(function (v) {
        if (v === undefined || v === null) return;
        if (k === 'look') { S.look = AL.norm(v); lookLoaded = true; return; }
        if (k === 'profile' || k === 'prefs') S[k] = Object.assign(S[k], v);
        else if (Array.isArray(v)) S[k] = v;
      });
    })).catch(function () { dbOK = false; toast('這個瀏覽器不能使用本機儲存，資料只會留在這次'); }).then(function () {
      if (!lookLoaded) S.look = AL.norm(null, S.prefs.theme);
      var have = S.profile.sections.map(function (s) { return s.id; });
      SECTIONS.forEach(function (s) { if (have.indexOf(s[0]) < 0) S.profile.sections.push({ id: s[0], on: true }); });
    });
  }

  // ---------- 圖片 ----------
  /** 選一張圖，縮到 max 邊長存起來，回傳圖片 id */
  function pickImage(max) {
    return new Promise(function (res) {
      FILE.value = '';
      FILE.onchange = function () {
        var f = FILE.files && FILE.files[0];
        if (!f) { res(''); return; }
        if (!/^image\//.test(f.type)) { toast('請選擇圖片檔'); res(''); return; }
        var rd = new FileReader();
        rd.onload = function () {
          var im = new Image();
          im.onload = function () {
            var k = Math.min(1, (max || 1080) / Math.max(im.naturalWidth, im.naturalHeight));
            var cv = document.createElement('canvas');
            cv.width = Math.max(1, Math.round(im.naturalWidth * k)); cv.height = Math.max(1, Math.round(im.naturalHeight * k));
            var g = cv.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, cv.width, cv.height);
            var keepAlpha = /png|webp|gif/.test(f.type);
            var url = keepAlpha ? cv.toDataURL('image/png') : cv.toDataURL('image/jpeg', 0.86);
            if (keepAlpha && url.length > 1600000) url = cv.toDataURL('image/jpeg', 0.86);
            var id = uid('m');
            img.put(id, url).then(function () { res(id); }, function () { toast('圖片沒有存到：裝置空間不足？'); res(''); });
          };
          im.onerror = function () { toast('讀不到這張圖片'); res(''); };
          im.src = rd.result;
        };
        rd.onerror = function () { toast('讀不到這張圖片'); res(''); };
        rd.readAsDataURL(f);
      };
      FILE.click();
    });
  }
  function hydrate(scope) {
    $$('img[data-img]', scope || R).forEach(function (el) {
      var id = el.getAttribute('data-img');
      if (!id || el.getAttribute('data-done') === id) return;
      el.setAttribute('data-done', id);
      img.get(id).then(function (u) { if (u) el.src = u; else el.removeAttribute('src'); });
    });
    $$('[data-bg]', scope || R).forEach(function (el) {
      var id = el.getAttribute('data-bg');
      if (!id || el.getAttribute('data-done') === id) return;
      el.setAttribute('data-done', id);
      img.get(id).then(function (u) { if (u) el.style.backgroundImage = 'url("' + u + '")'; });
    });
  }
  function imgTag(id, alt, cls) { return id ? '<img data-img="' + esc(id) + '" alt="' + esc(alt || '') + '"' + (cls ? ' class="' + cls + '"' : '') + '>' : ''; }

  // ---------- 分享／下載圖片（不含私人筆記） ----------
  // 圖片做好先給預覽：iPhone／iPad 長按圖片就能存到相簿；「分享」在點按當下呼叫系統分享表
  var exportOut = null;
  function shareImage(dataUrl, name) {
    var file = null;
    try {
      var bin = atob(dataUrl.split(',')[1]), arr = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
      file = new File([arr], name, { type: 'image/png' });
    } catch (e) { file = null; }
    exportOut = { url: dataUrl, name: name, file: file };
    var canShare = !!(file && navigator.canShare && navigator.canShare({ files: [file] }));
    openSheet('圖片做好了', '<div class="editor"><div class="pv" style="max-height:none"><img src="' + dataUrl + '" alt="' + esc(name) + '"></div></div><p class="muted" style="margin:10px 18px 0;font-size:12.5px">長按圖片可以存到相簿。分享出去的圖片不會包含任何私人筆記。</p>',
      (canShare ? '<button class="btn" data-act="exp-dl">下載</button><button class="btn p" data-act="exp-share">' + I.share + '分享</button>' : '<button class="btn p" data-act="exp-dl">下載圖片</button>'), { full: true });
  }
  function expShare() {
    if (!exportOut || !exportOut.file) return;
    navigator.share({ files: [exportOut.file], title: exportOut.name }).catch(function (e) { if (e && e.name !== 'AbortError') toast('沒有分享出去，可以改用下載'); });
  }
  function expDownload() {
    if (!exportOut) return;
    var a = document.createElement('a'); a.href = exportOut.url; a.download = exportOut.name; document.body.appendChild(a); a.click(); a.remove(); toast('已下載');
  }

  // ---------- 面板 ----------
  var sheetOnClose = null;
  function openSheet(title, body, foot, opt) {
    opt = opt || {};
    var wasOn = SH.classList.contains('on');
    SH.className = 'sheet' + (opt.full ? ' full' : '') + (wasOn ? ' on' : '');
    SH.scrollTop = 0;
    SH.innerHTML = '<div class="sh-h"><h3>' + esc(title) + '</h3>' + (opt.right || '') + '<button class="ib" data-act="close" aria-label="關閉">' + I.x + '</button></div>' +
      '<div class="sh-b">' + body + '</div>' + (foot ? '<div class="sh-f">' + foot + '</div>' : '');
    SH.setAttribute('aria-label', title);
    sheetOnClose = opt.onClose || null;
    requestAnimationFrame(function () { SH.classList.add('on'); SC.classList.add('on'); });
    hydrate(SH);
  }
  function closeSheet() {
    SH.classList.remove('on'); SC.classList.remove('on');
    var f = sheetOnClose; sheetOnClose = null; if (f) f();
    setTimeout(function () { if (!SH.classList.contains('on')) { SH.innerHTML = ''; ed = null; } }, 380);   // 關掉就放掉編到一半的那張
  }
  function confirmSheet(title, msg, okLabel, fn) {
    openSheet(title, '<p class="fm" style="line-height:1.7">' + esc(msg) + '</p>', '<button class="btn" data-act="close">取消</button><button class="btn p warn" data-act="confirm-ok">' + esc(okLabel) + '</button>');
    confirmFn = fn;
  }
  var confirmFn = null;
  function val(name) { var e = $('[name="' + name + '"]', SH); return e ? e.value.trim() : ''; }

  // ---------- 主題 ----------
  var curTheme = null, curId = '';
  function applyLook() {
    var a = AL.active(S.look);
    curTheme = a.t; curId = a.id;
    AL.apply(R, a.t, S.look);
    // 沒有自己挑過主題（還是預設的薄荷花園）→ 標記起來，讓統一介面（skin/Anima.css）換成餘溫夜藍
    var wkdef = a.id === 'forest-02' && S.look.recent.indexOf('forest-02') < 0 ? '1' : '0';
    R.setAttribute('data-wkdef', wkdef);
    if (window.AnimaStudio && AnimaStudio.isOpen()) AL.pauseApp(true);
    try { window.dispatchEvent(new CustomEvent('anima:look')); } catch (e) { /* 略過 */ }
    try {
      localStorage.setItem('anima.lookc', JSON.stringify({ id: a.id, p: a.t.paper, v: AT.vars(a.t), a: { mat: a.t.mat, nav: a.t.nav, btn: a.t.btn, frame: a.t.frame, music: a.t.music, deco: a.t.motifs.length ? 'on' : 'none', dark: a.t.dark ? '1' : '0', wkdef: wkdef } }));
    } catch (e) {}
  }
  // 自動切換：每分鐘看一次現在該用哪一款
  function autoCheck() {
    if (S.look.auto.mode === 'manual' || document.hidden) return;
    var id = AL.activeId(S.look);
    if (id === curId) return;
    applyLook();
    if (!(window.AnimaStudio && AnimaStudio.isOpen())) render();
    var fest = S.look.auto.mode === 'festival' && AT.festivalInfo(new Date());
    toast((fest ? '今天是' + fest.name + '，' : '') + '換成「' + AL.byId(S.look, id).name + '」了');
  }
  setInterval(autoCheck, 60000);
  document.addEventListener('visibilitychange', autoCheck);

  // ---------- 分頁 ----------
  var TABS = ['home', 'cards', 'items', 'friends', 'ocs'];
  var TIND = document.createElement('i');
  TIND.className = 'tind'; TIND.setAttribute('aria-hidden', 'true');
  $('.tabs').insertBefore(TIND, $('.tabs').firstChild);
  function paintTabs(t) {
    $$('.tabs button').forEach(function (b) { if (b.getAttribute('data-tab') === t) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
    TIND.style.setProperty('--ti', Math.max(0, TABS.indexOf(t)));
  }
  function setTab(t) {
    var from = TABS.indexOf(S.prefs.tab), to = TABS.indexOf(t);
    S.prefs.tab = t; persist('prefs');
    paintTabs(t);
    render(from !== to);
    V.scrollTop = 0;
    if (from !== to && !AL.reduced(S.look) && V.animate) V.animate([{ opacity: 0, transform: 'translateX(' + (to > from ? 22 : -22) + 'px)' }, { opacity: 1, transform: 'none' }], { duration: 340, easing: 'cubic-bezier(.2,.9,.15,1)' });
    if (from !== to && S.look.sound && curTheme) AL.sound(curTheme.sound);
  }
  function render(tabChanged) {
    var t = S.prefs.tab, h = '';
    if (t === 'cards') h = viewCards();
    else if (t === 'items') h = viewItems();
    else if (t === 'friends') h = viewFriends();
    else if (t === 'ocs') h = viewOcs();
    else h = viewHome();
    V.innerHTML = h;
    var old = $('.fab'); if (old) old.remove();
    if (t === 'items' || t === 'friends' || t === 'ocs' || t === 'cards') {
      var fab = document.createElement('button');
      fab.className = 'fab' + (tabChanged ? ' in' : ''); fab.setAttribute('data-act', 'new-' + t); fab.setAttribute('aria-label', { items: '新增收藏', friends: '新增同好', ocs: '新增 OC', cards: '新增自介卡' }[t]);
      fab.innerHTML = I.plus; R.appendChild(fab);
    }
    hydrate(V);
    if (t === 'home') renderHomeCard();
    if (t === 'cards') paintThumbs();
  }

  // ---------- 小窩主頁 ----------
  function viewHome() {
    var p = S.profile, h = '';
    h += '<div class="cover"' + (p.cover ? ' data-bg="' + esc(p.cover) + '" style="background-size:cover;background-position:center"' : '') + '>' + AL.decoHtml('dk') + '</div>';
    h += '<div class="who"><div class="avf"><div class="ava">' + (p.avatar ? imgTag(p.avatar, '頭像') : I.person) + '</div></div><div class="nm"><b>' + (p.name ? esc(p.name) : '還沒有名字') + '</b><span>' + (p.handle ? '@' + esc(p.handle.replace(/^@/, '')) : '點「布置小窩」放上你的名字') + '</span></div></div>';
    if (p.bio) h += '<p class="bio hand">' + esc(p.bio) + '</p>';
    var chips = [];
    if (p.mbti) chips.push(esc(p.mbti));
    if (p.birthday) chips.push(esc(fmtMD(p.birthday)) + ' 生');
    var stk = chips.map(function (c, i) { return '<span class="stk" style="--r:' + (i % 2 ? 2 : -2) + 'deg;background:var(--sheet)">' + c + '</span>'; }).join('') +
      (p.tags || []).map(function (t, i) { return '<span class="stk" style="--r:' + ([-3, 2, -1, 3, -2, 1][i % 6]) + 'deg">' + esc(t) + '</span>'; }).join('');
    if (stk) h += '<div class="stks">' + stk + '</div>';
    h += '<div class="sec row" style="margin-top:16px"><button class="btn p" data-act="edit-profile">' + I.edit + '布置小窩</button><button class="btn" data-act="share-home">' + I.share + '分享小窩</button></div>';
    if (!p.name && !S.items.length && !S.ocs.length && !S.cards.length) {
      h += '<div class="sec paper empty"><b>歡迎來到你的次元小窩</b>放上頭像、名字、喜歡的作品和推し，<br>再把谷子、同好和 OC 收進來。<br>坑單、周邊、OC 會跟著帳號同步。</div>';
    }
    (p.sections || []).forEach(function (s) { if (s.on) h += homeSection(s.id); });
    return h + '<div class="foot"></div>';
  }
  function secHead(title, act, label) { return '<div class="sec-h"><h2>' + esc(title) + '</h2>' + (act ? '<button class="more" data-act="' + act + '">' + esc(label || '全部') + '</button>' : '') + '</div>'; }
  function homeSection(id) {
    var p = S.profile;
    if (id === 'card') {
      var c = S.cards.filter(function (x) { return x.id === p.homeCard; })[0];
      if (!c) return '<div class="sec">' + secHead('我的自介卡') + '<button class="paper empty" style="width:100%" data-act="new-cards"><b>還沒有自介卡</b>做一張放在小窩門口，也能存成圖片分享</button></div>';
      return '<div class="sec">' + secHead('我的自介卡', 'go-cards', '換一張') + '<div class="homecard" data-act="open-card" data-id="' + esc(c.id) + '" role="button" tabindex="0" aria-label="打開自介卡"><i class="tape"></i><img id="homeCardImg" alt="' + esc(c.title || '自介卡') + '"></div></div>';
    }
    if (id === 'oshi') {
      if (!p.oshi.length) return '<div class="sec">' + secHead('推し') + '<button class="paper empty" style="width:100%" data-act="edit-profile"><b>還沒有推し</b>在「布置小窩」加上你最喜歡的角色</button></div>';
      return '<div class="sec">' + secHead('推し') + '<div class="oshi">' + p.oshi.map(function (o) { return '<div class="o"><b>' + esc(o.name) + '</b><span>' + esc(o.work || '') + '</span></div>'; }).join('') + '</div></div>';
    }
    if (id === 'music') {
      var m = p.music || {};
      if (!m.title) return '<div class="sec">' + secHead('正在聽') + '<button class="paper empty" style="width:100%" data-act="edit-profile"><b>還沒有在聽的歌</b>寫下最近循環的那首</button></div>';
      var host = W && W.host, conf = !!(host && host.music && host.music.configured);
      return '<div class="sec">' + secHead('正在聽') + '<div class="ticket"><div class="l"><b class="hand">' + esc(m.title) + '</b><span class="muted">' + esc(m.artist || '') + '</span></div><div class="r"><button data-act="music" aria-label="' + (conf ? '打開網易雲音樂' : '連接網易雲音樂') + '">' + (conf ? I.play : I.share) + '</button></div></div>' +
        (conf ? '' : '<p class="muted" style="font-size:12px;margin:6px 4px 0">連接網易雲音樂後可以直接播放</p>') + '</div>';
    }
    if (id === 'items') {
      var list = S.items.filter(function (x) { return x.status !== '願望清單'; });
      var favs = list.filter(function (x) { return x.fav; }).concat(list.filter(function (x) { return !x.fav; })).slice(0, 3);
      if (!favs.length) return '<div class="sec">' + secHead('收藏精選') + '<button class="paper empty" style="width:100%" data-act="new-items"><b>展示櫃還是空的</b>放進第一個谷子</button></div>';
      return '<div class="sec">' + secHead('收藏精選', 'go-items') + '<div class="polas">' + favs.map(function (x) {
        return '<button class="pola" data-act="open-item" data-id="' + esc(x.id) + '"><div class="ph"' + (x.imgs && x.imgs[0] ? ' data-bg="' + esc(x.imgs[0]) + '"' : '') + '></div><span>' + esc(x.name) + '</span></button>';
      }).join('') + '</div></div>';
    }
    if (id === 'ocs') {
      if (!S.ocs.length) return '<div class="sec">' + secHead('我的 OC') + '<button class="paper empty" style="width:100%" data-act="new-ocs"><b>還沒有 OC</b>建立你的第一個原創角色</button></div>';
      return '<div class="sec">' + secHead('我的 OC', 'go-ocs') + '<div class="idx">' + S.ocs.map(function (o) {
        return '<button class="c" data-act="open-oc" data-id="' + esc(o.id) + '"><div class="ph"' + (o.img ? ' data-bg="' + esc(o.img) + '"' : '') + '>' + (o.img ? '' : I.spark) + '</div><b>' + esc(o.name) + '</b><span>' + esc([o.species, o.world].filter(Boolean).join('／')) + '</span></button>';
      }).join('') + '</div></div>';
    }
    if (id === 'notice') {
      if (!p.notice) return '<div class="sec">' + secHead('公告欄') + '<button class="paper empty" style="width:100%" data-act="edit-profile"><b>公告欄空白</b>寫給來訪的同好：近況、NG、交換規則</button></div>';
      return '<div class="sec">' + secHead('公告欄') + '<div class="notice hand">' + esc(p.notice) + '</div></div>';
    }
    return '';
  }
  function cardData(c) {
    var d = { tpl: c.tpl, ratio: c.ratio, title: c.title, sub: c.sub, avatar: c.avatar ? imgCache[c.avatar] || '' : '', fields: c.fields };
    if (c.tpl === 'auto' && curTheme) { d.tpl = curTheme.cardTpl; d.pal = AT.cardPal(curTheme); }
    return d;
  }
  function tplName(id) { if (id === 'auto') return '跟隨主題'; var t = AC.TEMPLATES.filter(function (x) { return x.id === id; })[0]; return t ? t.n : ''; }
  function renderHomeCard() {
    var el = $('#homeCardImg');
    if (!el) return;
    var c = S.cards.filter(function (x) { return x.id === S.profile.homeCard; })[0];
    if (!c) return;
    ensure([c.avatar]).then(function () { var r = AC.render(cardData(c)); el.src = AC.svgUrl(r.svg); });
  }

  // 編輯小窩
  function editProfile() {
    var p = S.profile;
    var body = '<div class="fm">' +
      '<span class="fl">頭像與封面</span><div class="pick">' +
      '<button class="ph" data-act="pick-avatar" aria-label="換頭像"' + (p.avatar ? ' data-bg="' + esc(p.avatar) + '"' : '') + '>' + (p.avatar ? '' : I.person) + '</button>' +
      '<button class="ph" style="width:150px" data-act="pick-cover" aria-label="換封面"' + (p.cover ? ' data-bg="' + esc(p.cover) + '"' : '') + '>' + (p.cover ? '' : I.img) + '</button>' +
      (p.cover ? '<button class="btn" data-act="rm-cover" style="align-self:center">拿掉封面</button>' : '') + '</div>' +
      '<div class="two"><label><span class="fl">名字</span><input class="in" name="name" maxlength="24" value="' + esc(p.name) + '" placeholder="例如：みどり"></label>' +
      '<label><span class="fl">帳號</span><input class="in" name="handle" maxlength="24" value="' + esc(p.handle) + '" placeholder="midori_1027" autocapitalize="off"></label></div>' +
      '<label><span class="fl">一句話介紹</span><textarea class="ta" name="bio" maxlength="140" placeholder="喜歡熬夜聽歌、交換無料的二次元居民">' + esc(p.bio) + '</textarea></label>' +
      '<div class="two"><label><span class="fl">MBTI</span><input class="in" name="mbti" maxlength="8" value="' + esc(p.mbti) + '" placeholder="ISFP" autocapitalize="characters"></label>' +
      '<label><span class="fl">生日</span><input class="in" type="date" name="birthday" value="' + esc(p.birthday) + '"></label></div>' +
      '<label><span class="fl">坑位與標籤（用頓號或逗號分開）</span><input class="in" name="tags" value="' + esc((p.tags || []).join('、')) + '" placeholder="Vocaloid、原創 OC、恐怖遊戲"></label>' +
      '<span class="fl">推し</span><div id="oshiRows">' + p.oshi.map(oshiRow).join('') + '</div><button class="btn" data-act="add-oshi">' + I.plus + '加一位推し</button>' +
      '<div class="two"><label><span class="fl">正在聽的歌</span><input class="in" name="mtitle" value="' + esc(p.music.title) + '" placeholder="歌名"></label><label><span class="fl">歌手</span><input class="in" name="martist" value="' + esc(p.music.artist) + '" placeholder="歌手"></label></div>' +
      '<label><span class="fl">公告欄</span><textarea class="ta" name="notice" maxlength="400" placeholder="近況、NG、交換規則…">' + esc(p.notice) + '</textarea></label>' +
      '<span class="fl">首頁區塊（打勾的會顯示，可以調整順序）</span><div id="secRows">' + p.sections.map(secRow).join('') + '</div>' +
      '</div>';
    openSheet('布置小窩', body, '<button class="btn" data-act="close">取消</button><button class="btn p" data-act="save-profile">儲存</button>', { full: true });
    draftProfile = { avatar: p.avatar, cover: p.cover, sections: clone(p.sections) };
  }
  var draftProfile = null;
  function oshiRow(o) { return '<div class="row" style="margin-bottom:8px" data-row="oshi"><input class="in" data-k="name" value="' + esc(o.name || '') + '" placeholder="角色名" maxlength="24"><input class="in" data-k="work" value="' + esc(o.work || '') + '" placeholder="作品" maxlength="30"><button class="ib" data-act="rm-row" aria-label="刪除這位推し">' + I.x + '</button></div>'; }
  function secRow(s) {
    var n = (SECTIONS.filter(function (x) { return x[0] === s.id; })[0] || [s.id, s.id])[1];
    return '<div class="fitem' + (s.on ? '' : ' off') + '" data-sec="' + esc(s.id) + '"><button class="tg" data-act="sec-toggle" aria-pressed="' + !!s.on + '" aria-label="顯示' + esc(n) + '">' + I.check + '</button><span style="padding-top:5px">' + esc(n) + '</span><div class="ops"><button data-act="sec-up" aria-label="上移">' + I.up + '</button><button data-act="sec-down" aria-label="下移">' + I.down + '</button></div></div>';
  }
  function saveProfile() {
    var p = S.profile;
    p.name = val('name'); p.handle = val('handle').replace(/^@/, ''); p.bio = val('bio'); p.mbti = val('mbti').toUpperCase(); p.birthday = val('birthday');
    p.tags = val('tags').split(/[、,，\n]+/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 16);
    p.oshi = $$('[data-row="oshi"]', SH).map(function (r) { return { name: $('[data-k="name"]', r).value.trim(), work: $('[data-k="work"]', r).value.trim() }; }).filter(function (o) { return o.name; }).slice(0, 12);
    p.music = { title: val('mtitle'), artist: val('martist') };
    p.notice = val('notice');
    p.avatar = draftProfile.avatar; p.cover = draftProfile.cover; p.sections = draftProfile.sections;
    persist('profile');
    closeSheet(); render(); toast('小窩已更新');
  }

  // ---------- 自介卡 ----------
  function defaultFields(src) {
    var p = S.profile;
    if (src && src.kind === 'oc') {
      var o = src.oc;
      return [['名字', o.name], ['年齡', o.age], ['種族', o.species], ['世界觀', o.world], ['性格', o.personality], ['喜歡', o.likes], ['討厭', o.dislikes], ['故事', String(o.story || '').slice(0, 120)]].map(function (f) { return { id: uid('f'), label: f[0], value: f[1] || '', on: !!f[1] }; });
    }
    return [['暱稱', p.name], ['生日', p.birthday ? fmtMD(p.birthday) : ''], ['MBTI', p.mbti], ['坑位', (p.tags || []).join('、')], ['推し', p.oshi.map(function (o) { return o.name + (o.work ? '（' + o.work + '）' : ''); }).join('、')], ['喜歡的風格', ''], ['NG', ''], ['想說的話', p.bio]]
      .map(function (f) { return { id: uid('f'), label: f[0], value: f[1] || '', on: true }; });
  }
  function viewCards() {
    var h = '<div class="sec" style="margin-top:8px">' + secHead('自介卡工坊') + '<p class="muted" style="margin:-4px 2px 0;font-size:13px">選模板、勾要放的欄位，存成圖片分享；私人筆記不會出現在卡片上。</p></div>';
    if (!S.cards.length) return h + '<div class="sec paper empty"><b>還沒有自介卡</b>右下角的「＋」開始做第一張，會先帶入你在小窩填的資料。</div>';
    h += '<div class="cgrid">' + S.cards.map(function (c) {
      return '<button data-act="open-card" data-id="' + esc(c.id) + '"><div class="th" data-card="' + esc(c.id) + '">' + (c.id === S.profile.homeCard ? '<em>小窩首頁</em>' : '') + '</div><b>' + esc(c.title || '未命名') + '</b><small>' + esc(tplName(c.tpl)) + (c.kind === 'oc' ? '・OC 名片' : '') + '</small></button>';
    }).join('') + '</div><div class="foot"></div>';
    return h;
  }
  function paintThumbs() {
    $$('[data-card]', V).forEach(function (el) {
      var c = S.cards.filter(function (x) { return x.id === el.getAttribute('data-card'); })[0];
      if (!c) return;
      ensure([c.avatar]).then(function () { var r = AC.render(cardData(c)); el.style.backgroundImage = 'url("' + AC.svgUrl(r.svg) + '")'; });
    });
  }
  var ed = null;
  function newCard(src) {
    var p = S.profile;
    var c = { id: uid('c'), kind: src && src.kind === 'oc' ? 'oc' : 'self', ocId: src && src.oc ? src.oc.id : '', tpl: 'auto', ratio: 'tall',
      title: src && src.oc ? src.oc.name : (p.name || '我的自介'), sub: src && src.oc ? [src.oc.species, src.oc.world].filter(Boolean).join('・') : (p.handle ? '@' + p.handle : ''),
      avatar: src && src.oc ? src.oc.img : p.avatar, fields: defaultFields(src), updated: Date.now() };
    openCardEditor(c, true);
  }
  function openCardEditor(c, isNew) {
    ed = clone(c); ed.__new = !!isNew;
    var tpls = [{ id: 'auto', n: '跟隨主題' }].concat(AC.TEMPLATES).map(function (t) { return '<button class="tpl" data-act="tpl" data-id="' + t.id + '" aria-pressed="' + (ed.tpl === t.id) + '"><i data-tplpv="' + t.id + '"></i>' + esc(t.n) + '</button>'; }).join('');
    var ratios = Object.keys(AC.RATIOS).map(function (k) { return '<button class="chip" data-act="ratio" data-id="' + k + '" aria-pressed="' + (ed.ratio === k) + '">' + esc(AC.RATIOS[k][2]) + '</button>'; }).join('');
    var body = '<div class="editor"><div class="pv"><img id="cardPv" alt="卡片預覽"></div><p id="fitNote" class="muted" style="margin:6px 18px 0;font-size:12px" hidden>內容比較多，字會自動縮小；放不下時建議改用「長圖」。</p>' +
      '<div class="sec" style="margin-top:12px"><div class="sec-h"><h2>模板</h2></div></div><div class="tpls">' + tpls + '</div>' +
      '<div class="sec" style="margin-top:10px"><div class="chips" style="padding-left:0">' + ratios + '</div></div>' +
      '<div class="fm"><div class="two"><label><span class="fl">標題</span><input class="in" name="ctitle" maxlength="24" value="' + esc(ed.title) + '"></label><label><span class="fl">副標</span><input class="in" name="csub" maxlength="30" value="' + esc(ed.sub) + '"></label></div>' +
      '<span class="fl">頭像</span><div class="pick"><button class="ph" data-act="card-avatar" aria-label="換卡片頭像"' + (ed.avatar ? ' data-bg="' + esc(ed.avatar) + '"' : '') + '>' + (ed.avatar ? '' : I.person) + '</button>' + (ed.avatar ? '<button class="btn" data-act="card-avatar-rm" style="align-self:center">不放頭像</button>' : '') + '</div>' +
      '<span class="fl">欄位（打勾的會出現在卡片上）</span></div><div class="flist" id="flist">' + ed.fields.map(fieldRow).join('') + '</div>' +
      '<div class="fm" style="padding-top:10px"><button class="btn" data-act="add-field">' + I.plus + '新增欄位</button></div></div>';
    var foot = (ed.__new ? '' : '<button class="btn warn" data-act="del-card" aria-label="刪除這張卡">' + I.trash + '</button>') +
      '<button class="btn" data-act="export-card">' + I.share + '存成圖片</button><button class="btn p" data-act="save-card">儲存</button>';
    openSheet(ed.__new ? '新的自介卡' : '編輯自介卡', body, foot, { full: true, right: '<button class="btn" style="height:36px;padding:0 12px" data-act="set-home">' + (S.profile.homeCard === ed.id ? '已在小窩' : '放到小窩') + '</button>' });
    ensure([ed.avatar]).then(function () { paintCard(); paintTplThumbs(); });
  }
  function fieldRow(f) {
    return '<div class="fitem' + (f.on ? '' : ' off') + '" data-fid="' + esc(f.id) + '"><button class="tg" data-act="f-toggle" aria-pressed="' + !!f.on + '" aria-label="顯示這個欄位">' + I.check + '</button>' +
      '<div><input class="lb" data-k="label" value="' + esc(f.label) + '" maxlength="12" aria-label="欄位名稱"><textarea data-k="value" rows="1" maxlength="200" aria-label="' + esc(f.label) + '" placeholder="填寫內容">' + esc(f.value) + '</textarea></div>' +
      '<div class="ops"><button data-act="f-up" aria-label="上移">' + I.up + '</button><button data-act="f-down" aria-label="下移">' + I.down + '</button><button data-act="f-del" aria-label="刪除欄位">' + I.x + '</button></div></div>';
  }
  function readFields() {
    if (!ed) return;
    ed.title = val('ctitle'); ed.sub = val('csub');
    ed.fields = $$('#flist .fitem', SH).map(function (r) {
      var id = r.getAttribute('data-fid'), old = ed.fields.filter(function (f) { return f.id === id; })[0] || {};
      return { id: id, label: $('[data-k="label"]', r).value.trim() || '欄位', value: $('[data-k="value"]', r).value, on: old.on !== false };
    });
  }
  var pvT = 0;
  function paintCard() {
    clearTimeout(pvT);
    pvT = setTimeout(function () {
      if (!ed) return;
      var r = AC.render(cardData(ed)), im = $('#cardPv', SH);
      if (im) im.src = AC.svgUrl(r.svg);
      var n = $('#fitNote', SH); if (n) n.hidden = r.fit;
    }, 90);
  }
  function paintTplThumbs() {
    if (!ed) return;
    $$('[data-tplpv]', SH).forEach(function (el) {
      var d = cardData(Object.assign({}, ed, { tpl: el.getAttribute('data-tplpv') })); d.ratio = 'tall';
      el.style.backgroundImage = 'url("' + AC.svgUrl(AC.render(d).svg) + '")';
    });
  }
  function saveCard(silent) {
    readFields();
    var c = clone(ed); delete c.__new; c.updated = Date.now();
    var i = S.cards.findIndex(function (x) { return x.id === c.id; });
    if (i >= 0) S.cards[i] = c; else S.cards.unshift(c);
    ed.__new = false;
    if (!S.profile.homeCard && c.kind === 'self') { S.profile.homeCard = c.id; persist('profile'); }
    persist('cards');
    if (silent) return;
    ed = null; closeSheet(); render(); toast('自介卡已儲存');
  }

  // ---------- 收藏（谷子展示櫃） ----------
  function itemMatch(x) {
    var q = (S.prefs.q || '').toLowerCase();
    if (S.prefs.itemStatus && x.status !== S.prefs.itemStatus) return false;
    if (S.prefs.itemCat && x.cat !== S.prefs.itemCat) return false;
    if (q && [x.name, x.work, x.chara, x.series, x.note].join(' ').toLowerCase().indexOf(q) < 0) return false;
    return true;
  }
  function viewItems() {
    var own = S.items.filter(function (x) { return x.status === '已收藏' || x.status === '待到貨' || x.status === '預購中'; });
    var spent = own.reduce(function (a, x) { return a + num(x.price) * Math.max(1, num(x.qty, 1)); }, 0);
    var wish = S.items.filter(function (x) { return x.status === '願望清單'; }).length;
    var h = '<div class="stats"><div><b>' + own.length + '</b><span>件在手上／路上</span></div><div><b>' + esc(money(spent)) + '</b><span>總花費</span></div><div><b>' + wish + '</b><span>願望清單</span></div></div>';
    h += '<div class="sec" style="margin-top:12px"><label class="search">' + I.box + '<input type="search" data-act-input="q" value="' + esc(S.prefs.q || '') + '" placeholder="找名字、作品、角色" aria-label="搜尋收藏"></label></div>';
    h += '<div class="sec" style="margin-top:10px"><div class="chips">' + ['', ].concat(STATUS).map(function (s) { return '<button class="chip" data-act="f-status" data-id="' + esc(s) + '" aria-pressed="' + ((S.prefs.itemStatus || '') === s) + '">' + esc(s || '全部') + '</button>'; }).join('') + '</div>' +
      '<div class="chips" style="margin-top:8px">' + [''].concat(CATS).map(function (s) { return '<button class="chip" data-act="f-cat" data-id="' + esc(s) + '" aria-pressed="' + ((S.prefs.itemCat || '') === s) + '">' + esc(s || '所有種類') + '</button>'; }).join('') + '</div>' +
      '<div class="row" style="margin-top:10px">' + [['grid', '格狀'], ['cab', '玻璃櫃'], ['list', '清單']].map(function (v) { return '<button class="chip" data-act="view" data-id="' + v[0] + '" aria-pressed="' + (S.prefs.view === v[0]) + '">' + v[1] + '</button>'; }).join('') + '</div></div>';
    var list = S.items.filter(itemMatch);
    if (!S.items.length) return h + '<div class="sec paper empty"><b>展示櫃還是空的</b>按右下角的「＋」放進第一個谷子：吧唧、立牌、小卡都可以。</div>';
    if (!list.length) return h + '<div class="sec paper empty"><b>沒有符合的收藏</b>換個篩選條件或關鍵字看看。</div>';
    if (S.prefs.view === 'cab') {
      var rows = [];
      for (var i = 0; i < list.length; i += 3) rows.push(list.slice(i, i + 3));
      h += '<div class="cab">' + rows.map(function (r) { return '<div class="shelf">' + r.map(function (x) { return '<button data-act="open-item" data-id="' + esc(x.id) + '"><div class="ph"' + (x.imgs && x.imgs[0] ? ' data-bg="' + esc(x.imgs[0]) + '"' : '') + '>' + (x.imgs && x.imgs[0] ? '' : I.box) + '</div><span>' + esc(x.name) + '</span></button>'; }).join('') + '</div>'; }).join('') + '</div>';
    } else if (S.prefs.view === 'list') {
      h += '<div class="ilist">' + list.map(function (x) { return '<button data-act="open-item" data-id="' + esc(x.id) + '"><div class="ph"' + (x.imgs && x.imgs[0] ? ' data-bg="' + esc(x.imgs[0]) + '"' : '') + '></div><div class="tx"><b>' + (x.fav ? '★ ' : '') + esc(x.name) + '</b><span>' + esc([x.cat, x.work, x.chara].filter(Boolean).join('／')) + '</span></div><span class="st">' + esc(x.status) + '</span></button>'; }).join('') + '</div>';
    } else {
      h += '<div class="igrid">' + list.map(function (x) { return '<button data-act="open-item" data-id="' + esc(x.id) + '"><div class="ph">' + (x.imgs && x.imgs[0] ? imgTag(x.imgs[0], x.name) : I.box) + '</div><div class="tx"><b>' + (x.fav ? '★ ' : '') + esc(x.name) + '</b><span>' + esc([x.work, x.chara].filter(Boolean).join('／') || x.cat || '') + '</span><br><span class="st">' + esc(x.status) + '</span></div></button>'; }).join('') + '</div>';
    }
    return h + '<div class="foot"></div>';
  }
  var draftImgs = [];
  function itemForm(x) {
    var isNew = !x;
    x = x || { id: uid('g'), cat: '吧唧', status: '已收藏', date: today(), qty: 1, imgs: [], fav: false };
    draftImgs = (x.imgs || []).slice();
    var body = '<div class="fm"><span class="fl">照片（最多 6 張）</span><div class="pick" id="itemImgs"></div>' +
      '<label><span class="fl">名稱</span><input class="in" name="name" maxlength="40" value="' + esc(x.name || '') + '" placeholder="例如：鏡音鈴 生日吧唧 2025" required></label>' +
      '<div class="two"><label><span class="fl">種類</span><select class="sel" name="cat">' + CATS.map(function (c) { return '<option' + (x.cat === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label>' +
      '<label><span class="fl">狀態</span><select class="sel" name="status">' + STATUS.map(function (c) { return '<option' + (x.status === c ? ' selected' : '') + '>' + c + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="two"><label><span class="fl">作品</span><input class="in" name="work" maxlength="40" value="' + esc(x.work || '') + '"></label><label><span class="fl">角色</span><input class="in" name="chara" maxlength="40" value="' + esc(x.chara || '') + '"></label></div>' +
      '<div class="two"><label><span class="fl">系列／彈數</span><input class="in" name="series" maxlength="40" value="' + esc(x.series || '') + '"></label><label><span class="fl">入手日</span><input class="in" type="date" name="date" value="' + esc(x.date || '') + '"></label></div>' +
      '<div class="two"><label><span class="fl">單價（NT$）</span><input class="in" type="number" inputmode="decimal" min="0" name="price" value="' + esc(x.price || '') + '"></label><label><span class="fl">數量</span><input class="in" type="number" inputmode="numeric" min="1" name="qty" value="' + esc(x.qty || 1) + '"></label></div>' +
      '<label><span class="fl">備註</span><input class="in" name="note" maxlength="80" value="' + esc(x.note || '') + '" placeholder="例如：盲抽、代購、品相"></label>' +
      '<label><span class="fl">收藏故事</span><textarea class="ta" name="story" maxlength="600" placeholder="在哪裡遇到它、為什麼喜歡…">' + esc(x.story || '') + '</textarea></label>' +
      '<div class="toggle"><span>放進「收藏精選」優先顯示</span><button class="sw" role="switch" data-act="sw" name="fav" aria-checked="' + !!x.fav + '" aria-label="精選"></button></div></div>';
    openSheet(isNew ? '新增收藏' : '編輯收藏', body, '<button class="btn" data-act="close">取消</button><button class="btn p" data-act="save-item" data-id="' + esc(x.id) + '">' + (isNew ? '放進展示櫃' : '儲存') + '</button>', { full: true });
    paintDraftImgs();
  }
  function paintDraftImgs() {
    var box = $('#itemImgs', SH); if (!box) return;
    box.innerHTML = draftImgs.map(function (id, i) { return '<div class="ph" data-bg="' + esc(id) + '"><button class="x" data-act="rm-img" data-i="' + i + '" aria-label="拿掉這張">' + I.x + '</button></div>'; }).join('') +
      (draftImgs.length < 6 ? '<button class="ph" data-act="add-img" aria-label="加照片">' + I.plus + '</button>' : '');
    hydrate(box);
  }
  function saveItem(id) {
    var name = val('name');
    if (!name) { toast('先幫它取個名字'); var n = $('[name="name"]', SH); if (n) n.focus(); return; }
    var old = S.items.filter(function (x) { return x.id === id; })[0];
    var x = { id: id, name: name, cat: val('cat'), status: val('status'), work: val('work'), chara: val('chara'), series: val('series'), date: val('date'), price: num(val('price'), 0), qty: Math.max(1, Math.round(num(val('qty'), 1))), note: val('note'), story: val('story'),
      fav: $('[name="fav"]', SH).getAttribute('aria-checked') === 'true', imgs: draftImgs.slice(), created: old ? old.created : Date.now() };
    if (old) (old.imgs || []).forEach(function (m) { if (x.imgs.indexOf(m) < 0) img.del(m); });
    if (old) S.items[S.items.indexOf(old)] = x; else S.items.unshift(x);
    persist('items'); closeSheet(); render(); toast(old ? '已更新' : '放進展示櫃了');
  }
  function openItem(id) {
    var x = S.items.filter(function (i) { return i.id === id; })[0]; if (!x) return;
    var rows = [['種類', x.cat], ['狀態', x.status], ['作品', x.work], ['角色', x.chara], ['系列', x.series], ['入手日', fmtDate(x.date)], ['價格', x.price ? money(x.price) + (x.qty > 1 ? ' × ' + x.qty : '') : ''], ['備註', x.note]].filter(function (r) { return r[1]; });
    var body = (x.imgs && x.imgs.length ? '<div class="gal">' + x.imgs.map(function (m) { return imgTag(m, x.name); }).join('') + '</div>' : '') +
      '<dl class="kv">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      (x.story ? '<div class="sec"><div class="sec-h"><h2>收藏故事</h2></div><div class="notice hand">' + esc(x.story) + '</div></div>' : '');
    openSheet((x.fav ? '★ ' : '') + x.name, body, '<button class="btn warn" data-act="del-item" data-id="' + esc(x.id) + '" aria-label="刪除">' + I.trash + '</button><button class="btn" data-act="fav-item" data-id="' + esc(x.id) + '">' + (x.fav ? '取消精選' : '設為精選') + '</button><button class="btn p" data-act="edit-item" data-id="' + esc(x.id) + '">編輯</button>', { full: true });
  }

  // ---------- 同好手帳 ----------
  function viewFriends() {
    var f = S.prefs.friendFilter || 'all', q = (S.prefs.q || '').toLowerCase();
    var real = S.friends.filter(function (x) { return !x.npc; }).length, npc = S.friends.length - real;
    var h = '<div class="sec" style="margin-top:8px"><label class="search">' + I.person + '<input type="search" data-act-input="q" value="' + esc(S.prefs.q || '') + '" placeholder="找暱稱、坑、推し" aria-label="搜尋同好"></label></div>' +
      '<div class="sec" style="margin-top:10px"><div class="chips">' + [['all', '全部 ' + S.friends.length], ['real', '真實同好 ' + real], ['npc', '角色（NPC） ' + npc]].map(function (c) { return '<button class="chip" data-act="f-friend" data-id="' + c[0] + '" aria-pressed="' + (f === c[0]) + '">' + esc(c[1]) + '</button>'; }).join('') + '</div></div>';
    if (W && W.live) h += '<div class="sec" style="margin-top:10px"><button class="btn" data-act="import-warmth">' + I.plus + '把 WARMTH 裡的角色加進來（標成 NPC）</button></div>';
    var list = S.friends.filter(function (x) {
      if (f === 'real' && x.npc) return false;
      if (f === 'npc' && !x.npc) return false;
      if (q && [x.nick, x.works, x.oshi, (x.tags || []).join(' '), x.place].join(' ').toLowerCase().indexOf(q) < 0) return false;
      return true;
    });
    if (!S.friends.length) return h + '<div class="sec paper empty"><b>手帳還是空的</b>按「＋」記下在場次、群組或網路上認識的同好；私人筆記只有你看得到。</div>';
    if (!list.length) return h + '<div class="sec paper empty"><b>沒有符合的同好</b>換個篩選條件或關鍵字看看。</div>';
    h += '<div class="flist2">' + list.map(function (x) {
      var d = daysSince(x.met), hh = hue(x.nick);
      return '<button class="fc" data-act="open-friend" data-id="' + esc(x.id) + '"><div class="av"' + (x.avatar ? ' data-bg="' + esc(x.avatar) + '"' : ' style="background:hsl(' + hh + ' 45% 82%)"') + '>' + (x.avatar ? '' : esc(initial(x.nick))) + '</div>' +
        '<div class="tx"><b>' + esc(x.nick) + '</b>' + (x.npc ? '<span class="npc">NPC</span>' : '') + '<span>' + esc([x.works, x.oshi ? '推 ' + x.oshi : ''].filter(Boolean).join('　') || x.place || '') + '</span>' + (d !== null ? '<span>認識第 ' + (d + 1) + ' 天</span>' : '') + '</div>' +
        (x.rel ? '<span class="rel">' + esc(x.rel) + '</span>' : '') + '</button>';
    }).join('') + '</div><div class="foot"></div>';
    return h;
  }
  var draftAvatar = '';
  function friendForm(x) {
    var isNew = !x;
    x = x || { id: uid('p'), rel: '同好', met: today(), tags: [], npc: false };
    draftAvatar = x.avatar || '';
    var body = '<div class="fm"><span class="fl">頭像</span><div class="pick"><button class="ph" id="favatar" data-act="friend-avatar" aria-label="換頭像"' + (x.avatar ? ' data-bg="' + esc(x.avatar) + '"' : '') + '>' + (x.avatar ? '' : I.person) + '</button></div>' +
      '<div class="two"><label><span class="fl">暱稱</span><input class="in" name="nick" maxlength="24" value="' + esc(x.nick || '') + '" required></label><label><span class="fl">關係</span><select class="sel" name="rel">' + RELS.map(function (r) { return '<option' + (x.rel === r ? ' selected' : '') + '>' + r + '</option>'; }).join('') + '</select></label></div>' +
      '<div class="two"><label><span class="fl">在哪認識</span><input class="in" name="place" maxlength="40" value="' + esc(x.place || '') + '" placeholder="FF、群組、推特…"></label><label><span class="fl">認識日期</span><input class="in" type="date" name="met" value="' + esc(x.met || '') + '"></label></div>' +
      '<label><span class="fl">一起的坑</span><input class="in" name="works" maxlength="60" value="' + esc(x.works || '') + '"></label>' +
      '<label><span class="fl">TA 的推し</span><input class="in" name="oshi" maxlength="60" value="' + esc(x.oshi || '') + '"></label>' +
      '<label><span class="fl">喜好與雷點</span><input class="in" name="pref" maxlength="80" value="' + esc(x.pref || '') + '"></label>' +
      '<label><span class="fl">標籤（頓號分開）</span><input class="in" name="tags" value="' + esc((x.tags || []).join('、')) + '"></label>' +
      '<label><span class="fl"><span class="lock">' + I.lock + '私人筆記・只存在這台裝置，不會出現在分享圖片</span></span><textarea class="ta" name="note" maxlength="600">' + esc(x.note || '') + '</textarea></label>' +
      '<div class="toggle"><span>這是虛構角色（NPC），不是真實的人</span><button class="sw" role="switch" data-act="sw" name="npc" aria-checked="' + !!x.npc + '" aria-label="標成 NPC"></button></div></div>';
    openSheet(isNew ? '新增同好' : '編輯同好', body, '<button class="btn" data-act="close">取消</button><button class="btn p" data-act="save-friend" data-id="' + esc(x.id) + '">' + (isNew ? '記進手帳' : '儲存') + '</button>', { full: true });
  }
  function saveFriend(id) {
    var nick = val('nick');
    if (!nick) { toast('先寫上暱稱'); return; }
    var old = S.friends.filter(function (x) { return x.id === id; })[0];
    var x = Object.assign({}, old || {}, { id: id, nick: nick, rel: val('rel'), place: val('place'), met: val('met'), works: val('works'), oshi: val('oshi'), pref: val('pref'),
      tags: val('tags').split(/[、,，]+/).map(function (s) { return s.trim(); }).filter(Boolean).slice(0, 12), note: val('note'),
      npc: $('[name="npc"]', SH).getAttribute('aria-checked') === 'true', avatar: draftAvatar, created: old ? old.created : Date.now() });
    if (old && old.avatar && old.avatar !== x.avatar) img.del(old.avatar);
    if (old) S.friends[S.friends.indexOf(old)] = x; else S.friends.unshift(x);
    persist('friends'); closeSheet(); render(); toast(old ? '已更新' : '記進手帳了');
  }
  function openFriend(id) {
    var x = S.friends.filter(function (i) { return i.id === id; })[0]; if (!x) return;
    var d = daysSince(x.met);
    var rows = [['關係', x.rel], ['在哪認識', x.place], ['認識日期', x.met ? fmtDate(x.met) + (d !== null ? '（第 ' + (d + 1) + ' 天）' : '') : ''], ['一起的坑', x.works], ['TA 的推し', x.oshi], ['喜好與雷點', x.pref], ['標籤', (x.tags || []).join('、')]].filter(function (r) { return r[1]; });
    var body = '<div class="ochero" style="margin-bottom:6px"><div class="ph" style="width:84px;height:84px;border-radius:42px' + (x.avatar ? '' : ';background:hsl(' + hue(x.nick) + ' 45% 82%);font-size:30px;color:#333') + '"' + (x.avatar ? ' data-bg="' + esc(x.avatar) + '"' : '') + '>' + (x.avatar ? '' : esc(initial(x.nick))) + '</div><div><b>' + esc(x.nick) + '</b>' + (x.npc ? '<span class="npc">NPC</span>' : '') + '</div></div>' +
      '<dl class="kv">' + rows.map(function (r) { return '<dt>' + esc(r[0]) + '</dt><dd>' + esc(r[1]) + '</dd>'; }).join('') + '</dl>' +
      (x.note ? '<div class="sec"><div class="sec-h"><h2><span class="lock">' + I.lock + '私人筆記</span></h2></div><div class="notice">' + esc(x.note) + '</div></div>' : '');
    openSheet(x.nick, body, '<button class="btn warn" data-act="del-friend" data-id="' + esc(x.id) + '" aria-label="刪除">' + I.trash + '</button><button class="btn p" data-act="edit-friend" data-id="' + esc(x.id) + '">編輯</button>', { full: true });
  }
  function importWarmth() {
    if (!W || !W.live) return;
    W.api('/api/characters').then(function (list) {
      list = (Array.isArray(list) ? list : []).filter(function (c) { return c && c.name; });
      var have = S.friends.map(function (f) { return f.cid; });
      if (!list.length) { toast('WARMTH 裡還沒有角色'); return; }
      openSheet('加入 WARMTH 角色', '<p class="fm muted" style="font-size:13px">選好的角色會以 NPC 身分記進手帳，和真實同好分開。</p><div class="flist2">' + list.map(function (c) {
        var on = have.indexOf(c.id) >= 0;
        return '<button class="fc" data-act="pick-char" data-id="' + esc(c.id) + '" data-name="' + esc(c.name) + '"' + (on ? ' disabled aria-disabled="true"' : '') + '><div class="av" style="background:hsl(' + hue(c.name) + ' 45% 82%)">' + esc(initial(c.name)) + '</div><div class="tx"><b>' + esc(c.name) + '</b><span>' + esc(c.kind === 'npc' ? '新霓市居民' : '陪伴角色') + '</span></div><span class="rel">' + (on ? '已加入' : '加入') + '</span></button>';
      }).join('') + '</div>');
    }, function () { toast('讀不到 WARMTH 的角色，稍後再試'); });
  }

  // ---------- OC 圖鑑 ----------
  function viewOcs() {
    var h = '<div class="sec" style="margin-top:8px">' + secHead('OC 角色圖鑑') + '<p class="muted" style="margin:-4px 2px 0;font-size:13px">設定、關係、時間軸、委託紀錄都在這裡；每次儲存會留一個版本。</p></div>';
    if (!S.ocs.length) return h + '<div class="sec paper empty"><b>還沒有 OC</b>按「＋」建立你的第一個原創角色。</div>';
    return h + '<div class="ocgrid">' + S.ocs.map(function (o) {
      return '<button class="occ" data-act="open-oc" data-id="' + esc(o.id) + '"><div class="ph"' + (o.img ? ' data-bg="' + esc(o.img) + '"' : '') + '>' + (o.img ? '' : I.spark) + '</div><div class="tx"><b>' + esc(o.name) + '</b><span>' + esc([o.age, o.species, o.world].filter(Boolean).join('／')) + '</span></div></button>';
    }).join('') + '</div><div class="foot"></div>';
  }
  var draftOc = null;
  function ocForm(o) {
    var isNew = !o;
    o = o ? clone(o) : { id: uid('o'), rel: [], timeline: [], commissions: [], versions: [] };
    draftOc = o;
    var others = S.ocs.filter(function (x) { return x.id !== o.id; });
    var body = '<div class="fm"><span class="fl">立繪</span><div class="pick"><button class="ph" style="width:96px;height:128px" data-act="oc-img" aria-label="換立繪"' + (o.img ? ' data-bg="' + esc(o.img) + '"' : '') + '>' + (o.img ? '' : I.img) + '</button></div>' +
      '<label><span class="fl">名字</span><input class="in" name="name" maxlength="30" value="' + esc(o.name || '') + '" required></label>' +
      '<div class="two"><label><span class="fl">年齡</span><input class="in" name="age" maxlength="20" value="' + esc(o.age || '') + '"></label><label><span class="fl">種族</span><input class="in" name="species" maxlength="30" value="' + esc(o.species || '') + '"></label></div>' +
      '<label><span class="fl">世界觀</span><input class="in" name="world" maxlength="60" value="' + esc(o.world || '') + '"></label>' +
      '<label><span class="fl">性格</span><textarea class="ta" name="personality" maxlength="300">' + esc(o.personality || '') + '</textarea></label>' +
      '<div class="two"><label><span class="fl">喜歡</span><input class="in" name="likes" maxlength="80" value="' + esc(o.likes || '') + '"></label><label><span class="fl">討厭</span><input class="in" name="dislikes" maxlength="80" value="' + esc(o.dislikes || '') + '"></label></div>' +
      '<label><span class="fl">故事</span><textarea class="ta" name="story" maxlength="2000" style="min-height:120px">' + esc(o.story || '') + '</textarea></label>' +
      '<label><span class="fl">服裝與外觀</span><textarea class="ta" name="outfits" maxlength="600">' + esc(o.outfits || '') + '</textarea></label>' +
      '<span class="fl">關係</span><div id="relRows">' + (o.rel || []).map(function (r) { return relRow(r, others); }).join('') + '</div><button class="btn" data-act="add-rel">' + I.plus + '加一段關係</button>' +
      '<span class="fl">時間軸</span><div id="tlRows">' + (o.timeline || []).map(tlRow).join('') + '</div><button class="btn" data-act="add-tl">' + I.plus + '加一個事件</button>' +
      '<span class="fl">委託紀錄</span><div id="cmRows">' + (o.commissions || []).map(cmRow).join('') + '</div><button class="btn" data-act="add-cm">' + I.plus + '加一筆委託</button>' +
      '</div>';
    openSheet(isNew ? '新的 OC' : '編輯 ' + (o.name || 'OC'), body, '<button class="btn" data-act="close">取消</button><button class="btn p" data-act="save-oc">' + (isNew ? '建立' : '儲存') + '</button>', { full: true });
  }
  function relRow(r, others) {
    others = others || S.ocs;
    return '<div class="row" style="margin-bottom:8px" data-row="rel"><input class="in" data-k="to" list="ocNames" value="' + esc(r.to || '') + '" placeholder="對象" maxlength="30"><input class="in" data-k="kind" value="' + esc(r.kind || '') + '" placeholder="關係（青梅竹馬…）" maxlength="30"><button class="ib" data-act="rm-row" aria-label="刪除">' + I.x + '</button>' +
      '<datalist id="ocNames">' + others.map(function (o) { return '<option value="' + esc(o.name) + '">'; }).join('') + '</datalist></div>';
  }
  function tlRow(t) { return '<div class="row" style="margin-bottom:8px" data-row="tl"><input class="in" data-k="date" value="' + esc(t.date || '') + '" placeholder="時間（例：第 3 年春）" maxlength="30" style="flex:0 0 40%"><input class="in" data-k="text" value="' + esc(t.text || '') + '" placeholder="發生的事" maxlength="120"><button class="ib" data-act="rm-row" aria-label="刪除">' + I.x + '</button></div>'; }
  function cmRow(c) {
    return '<div class="paper" style="padding:10px;margin-bottom:8px" data-row="cm"><div class="two"><input class="in" data-k="artist" value="' + esc(c.artist || '') + '" placeholder="繪師" maxlength="40"><input class="in" data-k="price" type="number" min="0" inputmode="decimal" value="' + esc(c.price || '') + '" placeholder="金額"></div>' +
      '<div class="two" style="margin-top:8px"><input class="in" data-k="due" type="date" value="' + esc(c.due || '') + '" aria-label="交稿日"><input class="in" data-k="license" value="' + esc(c.license || '') + '" placeholder="授權範圍" maxlength="60"></div>' +
      '<div class="toggle" style="padding:8px 0 0"><span>已完成</span><button class="sw" role="switch" data-act="sw" data-k="done" aria-checked="' + !!c.done + '" aria-label="已完成"></button><button class="ib" data-act="rm-row" aria-label="刪除這筆委託">' + I.trash + '</button></div></div>';
  }
  function saveOc() {
    var name = val('name');
    if (!name) { toast('先幫 TA 取名字'); return; }
    var o = draftOc, old = S.ocs.filter(function (x) { return x.id === o.id; })[0];
    var next = Object.assign({}, o, { name: name, age: val('age'), species: val('species'), world: val('world'), personality: val('personality'), likes: val('likes'), dislikes: val('dislikes'), story: val('story'), outfits: val('outfits'),
      rel: $$('[data-row="rel"]', SH).map(function (r) { return { to: $('[data-k="to"]', r).value.trim(), kind: $('[data-k="kind"]', r).value.trim() }; }).filter(function (r) { return r.to; }),
      timeline: $$('[data-row="tl"]', SH).map(function (r) { return { date: $('[data-k="date"]', r).value.trim(), text: $('[data-k="text"]', r).value.trim() }; }).filter(function (r) { return r.text; }),
      commissions: $$('[data-row="cm"]', SH).map(function (r) { return { artist: $('[data-k="artist"]', r).value.trim(), price: num($('[data-k="price"]', r).value, 0), due: $('[data-k="due"]', r).value, license: $('[data-k="license"]', r).value.trim(), done: $('[data-k="done"]', r).getAttribute('aria-checked') === 'true' }; }).filter(function (r) { return r.artist || r.price; }),
      updated: Date.now() });
    if (old) {
      var snap = clone(old); delete snap.versions;
      next.versions = [{ at: Date.now(), data: snap }].concat(old.versions || []).slice(0, 20);
      S.ocs[S.ocs.indexOf(old)] = next;
    } else { next.created = Date.now(); next.versions = []; S.ocs.unshift(next); }
    persist('ocs'); closeSheet(); render(); toast(old ? '已儲存（留了一個版本）' : 'OC 建立了');
  }
  function openOc(id) {
    var o = S.ocs.filter(function (x) { return x.id === id; })[0]; if (!o) return;
    var meta = [o.age, o.species, o.world].filter(Boolean);
    var sec = function (t, v) { return v ? '<div class="sec"><div class="sec-h"><h2>' + esc(t) + '</h2></div><p style="margin:0 2px;white-space:pre-wrap;line-height:1.7">' + esc(v) + '</p></div>' : ''; };
    var body = '<div class="ochero"><div class="ph"' + (o.img ? ' data-bg="' + esc(o.img) + '"' : '') + '>' + (o.img ? '' : I.spark) + '</div><div><b class="hand">' + esc(o.name) + '</b><div class="stks" style="margin:8px 0 0">' + meta.map(function (m, i) { return '<span class="stk" style="--r:' + (i % 2 ? 2 : -2) + 'deg">' + esc(m) + '</span>'; }).join('') + '</div></div></div>' +
      sec('性格', o.personality) + ((o.likes || o.dislikes) ? '<dl class="kv">' + (o.likes ? '<dt>喜歡</dt><dd>' + esc(o.likes) + '</dd>' : '') + (o.dislikes ? '<dt>討厭</dt><dd>' + esc(o.dislikes) + '</dd>' : '') + '</dl>' : '') +
      sec('故事', o.story) + sec('服裝與外觀', o.outfits) +
      (o.rel && o.rel.length ? '<div class="sec"><div class="sec-h"><h2>關係</h2></div><dl class="kv" style="margin:0 2px">' + o.rel.map(function (r) { var t = S.ocs.filter(function (x) { return x.name === r.to; })[0]; return '<dt>' + esc(r.kind || '關係') + '</dt><dd>' + (t ? '<button class="more" style="color:var(--accent)" data-act="open-oc" data-id="' + esc(t.id) + '">' + esc(r.to) + '</button>' : esc(r.to)) + '</dd>'; }).join('') + '</dl></div>' : '') +
      (o.timeline && o.timeline.length ? '<div class="sec"><div class="sec-h"><h2>時間軸</h2></div><div class="tl">' + o.timeline.map(function (t) { return '<div><small>' + esc(t.date) + '</small>' + esc(t.text) + '</div>'; }).join('') + '</div></div>' : '') +
      (o.commissions && o.commissions.length ? '<div class="sec"><div class="sec-h"><h2>委託紀錄</h2><span class="more">' + esc(money(o.commissions.reduce(function (a, c) { return a + num(c.price); }, 0))) + '</span></div><div class="sub-list">' + o.commissions.map(function (c) { return '<div class="li"><span><b style="font-weight:400">' + esc(c.artist || '未填繪師') + '</b><br><small class="muted">' + esc([c.due ? '交稿 ' + fmtMD(c.due) : '', c.license].filter(Boolean).join('　')) + '</small></span><span>' + (c.price ? esc(money(c.price)) : '') + '<br><small class="muted">' + (c.done ? '已完成' : '進行中') + '</small></span></div>'; }).join('') + '</div></div>' : '') +
      (o.versions && o.versions.length ? '<div class="sec"><div class="sec-h"><h2>版本紀錄</h2></div><div class="sub-list">' + o.versions.slice(0, 8).map(function (v, i) { var dt = new Date(v.at); return '<div class="li"><span>' + (dt.getMonth() + 1) + ' 月 ' + dt.getDate() + ' 日 ' + String(dt.getHours()).padStart(2, '0') + ':' + String(dt.getMinutes()).padStart(2, '0') + ' 的版本</span><button class="more" data-act="restore-oc" data-id="' + esc(o.id) + '" data-i="' + i + '">還原</button></div>'; }).join('') + '</div></div>' : '') +
      '<div class="foot"></div>';
    openSheet(o.name, body, '<button class="btn warn" data-act="del-oc" data-id="' + esc(o.id) + '" aria-label="刪除">' + I.trash + '</button><button class="btn" data-act="oc-card" data-id="' + esc(o.id) + '">生成 OC 名片</button><button class="btn p" data-act="edit-oc" data-id="' + esc(o.id) + '">編輯</button>', { full: true });
  }

  // ---------- 設定（主題、備份） ----------
  function openSettings() {
    var a = AL.active(S.look), mm = AT.BYID[a.base], sr = AT.SERIES.filter(function (x) { return x.id === mm.series; })[0];
    var body = '<div class="sec" style="margin-top:4px"><div class="sec-h"><h2>主題</h2></div></div>' +
      '<button class="tsentry" data-act="studio">' + AL.mock(a.t, { w: 78 }) + '<span><small>目前主題</small><b>' + esc(a.name) + '</b><small>' + esc(a.custom ? '我的主題・以「' + mm.name + '」混搭' : sr.n) + '</small><span class="btn p">打開主題工作室</span></span></button>' +
      '<div class="sec"><div class="sec-h"><h2>備份</h2></div><p class="muted" style="margin:0 2px 10px;font-size:13px;line-height:1.6">坑單、推角、周邊和 OC 會跟著帳號同步。同好筆記和舊的自介卡只在這台裝置，換手機前先匯出備份（含圖片和私人筆記，請自己保管）。</p>' +
      '<div class="row wrap"><button class="btn p" data-act="export-json">匯出備份</button><button class="btn" data-act="import-json">從備份還原</button></div></div>' +
      '<div class="sec"><div class="sec-h"><h2>隱私</h2></div><p class="muted" style="margin:0 2px;font-size:13px;line-height:1.6">分享出去的自介卡、小窩圖片只會有你勾選的欄位；同好的私人筆記永遠不會被放進任何圖片。</p></div>' +
      '<div class="sec"><button class="btn warn" data-act="wipe">清除這台裝置上的舊資料</button></div><div class="foot"></div>';
    openSheet('主題與備份', body, '', { full: true });
  }
  function exportJSON() {
    var ids = [];
    if (S.profile.avatar) ids.push(S.profile.avatar); if (S.profile.cover) ids.push(S.profile.cover);
    S.cards.forEach(function (c) { if (c.avatar) ids.push(c.avatar); });
    S.items.forEach(function (x) { (x.imgs || []).forEach(function (m) { ids.push(m); }); });
    S.friends.forEach(function (x) { if (x.avatar) ids.push(x.avatar); });
    S.ocs.forEach(function (x) { if (x.img) ids.push(x.img); });
    ids = ids.filter(function (v, i, a) { return v && a.indexOf(v) === i; });
    Promise.all(ids.map(function (id) { return img.get(id).then(function (u) { return [id, u]; }); })).then(function (pairs) {
      var images = {}; pairs.forEach(function (p) { if (p[1]) images[p[0]] = p[1]; });
      var data = { app: 'ANIMA', version: 1, exported: new Date().toISOString(), profile: S.profile, cards: S.cards, items: S.items, friends: S.friends, ocs: S.ocs, prefs: { theme: S.prefs.theme }, look: S.look, images: images };
      var blob = new Blob([JSON.stringify(data)], { type: 'application/json' });
      var a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'anima-備份-' + today() + '.json';
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
      toast('備份檔已匯出');
    });
  }
  function importJSON() {
    JSONF.value = '';
    JSONF.onchange = function () {
      var f = JSONF.files && JSONF.files[0]; if (!f) return;
      var rd = new FileReader();
      rd.onload = function () {
        var d = null; try { d = JSON.parse(rd.result); } catch (e) { d = null; }
        if (!d || d.app !== 'ANIMA') { toast('這不是 ANIMA 的備份檔'); return; }
        confirmSheet('從備份還原', '會用備份檔取代現在 ANIMA 裡的全部資料（' + (d.items || []).length + ' 件收藏、' + (d.friends || []).length + ' 位同好、' + (d.ocs || []).length + ' 個 OC）。', '取代並還原', function () {
          var imgs = d.images || {};
          Promise.all(Object.keys(imgs).map(function (id) { return /^data:image\//.test(imgs[id]) ? img.put(id, imgs[id]) : null; })).then(function () {
            S.profile = Object.assign(S.profile, d.profile || {}); S.cards = d.cards || []; S.items = d.items || []; S.friends = d.friends || []; S.ocs = d.ocs || [];
            if (d.prefs && d.prefs.theme) S.prefs.theme = d.prefs.theme;
            S.look = d.look ? AL.norm(d.look) : AL.norm(null, d.prefs && d.prefs.theme);
            ['profile', 'cards', 'items', 'friends', 'ocs', 'prefs', 'look'].forEach(persist);
            applyLook(); closeSheet(); render(); toast('已從備份還原');
          }, function () { toast('還原失敗：裝置空間不足？'); });
        });
      };
      rd.readAsText(f);
    };
    JSONF.click();
  }
  function wipe() {
    confirmSheet('清除所有資料', '會刪掉這台裝置上的主題、舊的自介卡、同好筆記和搬家前的資料，無法復原。已經搬進小窩的坑單、周邊和 OC 不受影響。建議先匯出備份。', '全部清除', function () {
      img.all().then(function (keys) { return Promise.all((keys || []).map(img.del)); }).catch(function () {}).then(function () {
        S.profile = { name: '', handle: '', bio: '', mbti: '', birthday: '', avatar: '', cover: '', tags: [], oshi: [], music: { title: '', artist: '' }, notice: '', homeCard: '', sections: SECTIONS.map(function (s) { return { id: s[0], on: true }; }) };
        S.cards = []; S.items = []; S.friends = []; S.ocs = []; S.look = AL.norm(null);
        ['profile', 'cards', 'items', 'friends', 'ocs', 'look'].forEach(persist);
        applyLook(); closeSheet(); setTab('home'); toast('已清除');
      });
    });
  }

  // 分享小窩：把公開資料排成一張卡（不含任何私人筆記）
  function shareHome() {
    var p = S.profile;
    if (!p.name) { toast('先在「布置小窩」放上名字'); return; }
    var fields = [['生日', p.birthday ? fmtMD(p.birthday) : ''], ['MBTI', p.mbti], ['坑位', (p.tags || []).join('、')], ['推し', p.oshi.map(function (o) { return o.name; }).join('、')], ['正在聽', p.music.title ? p.music.title + (p.music.artist ? '／' + p.music.artist : '') : ''], ['收藏', S.items.length ? S.items.filter(function (x) { return x.status === '已收藏'; }).length + ' 件谷子' : ''], ['OC', S.ocs.map(function (o) { return o.name; }).join('、')], ['公告', p.notice]]
      .filter(function (f) { return f[1]; }).map(function (f) { return { label: f[0], value: f[1], on: true }; });
    ensure([p.avatar]).then(function () {
      var r = AC.render({ tpl: curTheme ? curTheme.cardTpl : 'mint', pal: curTheme ? AT.cardPal(curTheme) : null, ratio: 'long', title: p.name, sub: p.handle ? '@' + p.handle : (p.bio || ''), avatar: p.avatar ? imgCache[p.avatar] : '', fields: fields });
      return AC.toPng(r.svg, r.w, r.h);
    }).then(function (png) { shareImage(png, 'anima-小窩.png'); }, function () { toast('圖片做不出來，稍後再試'); });
  }

  // ---------- 事件 ----------
  R.addEventListener('click', function (e) {
    var tab = e.target.closest('.tabs [data-tab]');
    if (tab) { setTab(tab.getAttribute('data-tab')); return; }
    if (e.target.closest('#toHome')) { if (window.AnimaNest) AnimaNest.leave(); else if (W && W.back) W.back(); else location.href = 'Home.dc.html'; return; }
    var t = e.target.closest('[data-act]');
    if (!t || !R.contains(t) || t.disabled) return;
    var a = t.getAttribute('data-act'), id = t.getAttribute('data-id');
    switch (a) {
      case 'close': closeSheet(); break;
      case 'confirm-ok': { var f = confirmFn; confirmFn = null; if (f) f(); break; }
      case 'settings': openSettings(); break;
      case 'studio': if (window.AnimaStudio) { if (SH.classList.contains('on')) { closeSheet(); setTimeout(function () { AnimaStudio.open(); }, 160); } else AnimaStudio.open(); } break;
      case 'export-json': if (window.AnimaNest) AnimaNest.backup('out'); else exportJSON(); break;
      case 'import-json': if (window.AnimaNest) AnimaNest.backup('in'); else importJSON(); break;
      case 'wipe': wipe(); break;
      // 小窩
      case 'edit-profile': editProfile(); break;
      case 'save-profile': saveProfile(); break;
      case 'share-home': shareHome(); break;
      case 'pick-avatar': pickImage(640).then(function (m) { if (!m) return; draftProfile.avatar = m; t.setAttribute('data-bg', m); t.removeAttribute('data-done'); t.innerHTML = ''; hydrate(SH); }); break;
      case 'pick-cover': pickImage(1280).then(function (m) { if (!m) return; draftProfile.cover = m; t.setAttribute('data-bg', m); t.removeAttribute('data-done'); t.innerHTML = ''; hydrate(SH); }); break;
      case 'rm-cover': draftProfile.cover = ''; var cv = $('[data-act="pick-cover"]', SH); if (cv) { cv.style.backgroundImage = ''; cv.removeAttribute('data-bg'); cv.innerHTML = I.img; } t.remove(); break;
      case 'add-oshi': $('#oshiRows', SH).insertAdjacentHTML('beforeend', oshiRow({})); $('#oshiRows', SH).lastElementChild.querySelector('input').focus(); break;
      case 'rm-row': { var row = t.closest('[data-row]'); if (row) row.remove(); break; }
      case 'sec-toggle': case 'sec-up': case 'sec-down': {
        var r0 = t.closest('[data-sec]'), sid = r0.getAttribute('data-sec'), arr = draftProfile.sections, ix = arr.findIndex(function (s) { return s.id === sid; });
        if (a === 'sec-toggle') arr[ix].on = !arr[ix].on;
        else { var j = a === 'sec-up' ? ix - 1 : ix + 1; if (j < 0 || j >= arr.length) break; var tmp = arr[ix]; arr[ix] = arr[j]; arr[j] = tmp; }
        $('#secRows', SH).innerHTML = arr.map(secRow).join(''); break;
      }
      case 'music': { var host = W && W.host; if (host && host.music) { if (host.music.configured) host.music.open(); else if (host.music.cloud) host.music.cloud(); else host.music.setup(); } else toast('從 WARMTH OS 打開才能使用播放器'); break; }
      case 'go-cards': setTab('cards'); break;
      case 'go-items': setTab('items'); break;
      case 'go-ocs': setTab('ocs'); break;
      // 自介卡
      case 'new-cards': newCard(); break;
      case 'open-card': { var c = S.cards.filter(function (x) { return x.id === id; })[0]; if (c) openCardEditor(c, false); break; }
      case 'tpl': readFields(); ed.tpl = id; $$('[data-act="tpl"]', SH).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-id') === id); }); paintCard(); break;
      case 'ratio': ed.ratio = id; $$('[data-act="ratio"]', SH).forEach(function (b) { b.setAttribute('aria-pressed', b.getAttribute('data-id') === id); }); paintCard(); break;
      case 'card-avatar': pickImage(640).then(function (m) { if (!m) return; ed.avatar = m; t.setAttribute('data-bg', m); t.removeAttribute('data-done'); t.innerHTML = ''; hydrate(SH); paintCard(); paintTplThumbs(); }); break;
      case 'card-avatar-rm': ed.avatar = ''; var ca = $('[data-act="card-avatar"]', SH); if (ca) { ca.style.backgroundImage = ''; ca.removeAttribute('data-bg'); ca.innerHTML = I.person; } t.remove(); paintCard(); paintTplThumbs(); break;
      case 'f-toggle': { readFields(); var fr = t.closest('[data-fid]'), fd = ed.fields.filter(function (f) { return f.id === fr.getAttribute('data-fid'); })[0]; fd.on = !fd.on; fr.classList.toggle('off', !fd.on); t.setAttribute('aria-pressed', fd.on); paintCard(); break; }
      case 'f-up': case 'f-down': case 'f-del': {
        readFields();
        var fr2 = t.closest('[data-fid]'), fi = ed.fields.findIndex(function (f) { return f.id === fr2.getAttribute('data-fid'); });
        if (a === 'f-del') ed.fields.splice(fi, 1);
        else { var fj = a === 'f-up' ? fi - 1 : fi + 1; if (fj < 0 || fj >= ed.fields.length) break; var tf = ed.fields[fi]; ed.fields[fi] = ed.fields[fj]; ed.fields[fj] = tf; }
        $('#flist', SH).innerHTML = ed.fields.map(fieldRow).join(''); paintCard(); break;
      }
      case 'add-field': readFields(); ed.fields.push({ id: uid('f'), label: '新欄位', value: '', on: true }); $('#flist', SH).innerHTML = ed.fields.map(fieldRow).join(''); var last = $('#flist', SH).lastElementChild; if (last) last.querySelector('textarea').focus(); break;
      case 'save-card': saveCard(); break;
      case 'set-home': { var hid = ed.id; saveCard(); S.profile.homeCard = hid; persist('profile'); setTab('home'); toast('已放到小窩門口'); break; }
      case 'export-card': saveCard(true); render(); ensure([ed.avatar]).then(function () { var r = AC.render(cardData(ed)); return AC.toPng(r.svg, r.w, r.h); }).then(function (png) { shareImage(png, (ed.title || 'anima') + '.png'); }, function () { toast('圖片做不出來，稍後再試'); }); break;
      case 'del-card': confirmSheet('刪除自介卡', '確定刪除「' + (ed && ed.title || '這張卡') + '」？', '刪除', (function (cid) { return function () { S.cards = S.cards.filter(function (x) { return x.id !== cid; }); if (S.profile.homeCard === cid) { S.profile.homeCard = ''; persist('profile'); } persist('cards'); ed = null; closeSheet(); render(); toast('已刪除'); }; })(ed && ed.id)); break;
      // 收藏
      case 'new-items': itemForm(null); break;
      case 'open-item': openItem(id); break;
      case 'edit-item': itemForm(S.items.filter(function (x) { return x.id === id; })[0]); break;
      case 'save-item': saveItem(id); break;
      case 'fav-item': { var it = S.items.filter(function (x) { return x.id === id; })[0]; if (it) { it.fav = !it.fav; persist('items'); render(); openItem(id); } break; }
      case 'del-item': confirmSheet('刪除收藏', '確定把這件收藏從展示櫃拿掉？照片也會一起刪除。', '刪除', function () { var it2 = S.items.filter(function (x) { return x.id === id; })[0]; if (it2) (it2.imgs || []).forEach(img.del); S.items = S.items.filter(function (x) { return x.id !== id; }); persist('items'); closeSheet(); render(); toast('已刪除'); }); break;
      case 'add-img': pickImage(1280).then(function (m) { if (m) { draftImgs.push(m); paintDraftImgs(); } }); break;
      case 'rm-img': { var ii = +t.getAttribute('data-i'); var m0 = draftImgs.splice(ii, 1)[0]; if (m0 && !S.items.some(function (x) { return (x.imgs || []).indexOf(m0) >= 0; })) img.del(m0); paintDraftImgs(); break; }
      case 'f-status': S.prefs.itemStatus = id || ''; persist('prefs'); render(); break;
      case 'f-cat': S.prefs.itemCat = id || ''; persist('prefs'); render(); break;
      case 'view': S.prefs.view = id; persist('prefs'); render(); break;
      // 同好
      case 'new-friends': friendForm(null); break;
      case 'open-friend': openFriend(id); break;
      case 'edit-friend': friendForm(S.friends.filter(function (x) { return x.id === id; })[0]); break;
      case 'save-friend': saveFriend(id); break;
      case 'del-friend': confirmSheet('刪除同好', '確定從手帳刪除？私人筆記也會一起刪除。', '刪除', function () { var fx = S.friends.filter(function (x) { return x.id === id; })[0]; if (fx && fx.avatar) img.del(fx.avatar); S.friends = S.friends.filter(function (x) { return x.id !== id; }); persist('friends'); closeSheet(); render(); toast('已刪除'); }); break;
      case 'friend-avatar': pickImage(480).then(function (m) { if (!m) return; draftAvatar = m; t.setAttribute('data-bg', m); t.removeAttribute('data-done'); t.innerHTML = ''; hydrate(SH); }); break;
      case 'f-friend': S.prefs.friendFilter = id; persist('prefs'); render(); break;
      case 'import-warmth': importWarmth(); break;
      case 'pick-char': {
        S.friends.unshift({ id: uid('p'), cid: id, nick: t.getAttribute('data-name'), rel: '其他', place: 'WARMTH', met: today(), works: '', oshi: '', pref: '', tags: ['WARMTH'], note: '', npc: true, created: Date.now() });
        persist('friends'); t.disabled = true; var lb = t.querySelector('.rel'); if (lb) lb.textContent = '已加入'; render(); toast('已以 NPC 身分加入'); break;
      }
      // OC
      case 'new-ocs': ocForm(null); break;
      case 'open-oc': openOc(id); break;
      case 'edit-oc': ocForm(S.ocs.filter(function (x) { return x.id === id; })[0]); break;
      case 'save-oc': saveOc(); break;
      case 'oc-img': pickImage(1280).then(function (m) { if (!m) return; draftOc.img = m; t.setAttribute('data-bg', m); t.removeAttribute('data-done'); t.innerHTML = ''; hydrate(SH); }); break;
      case 'add-rel': $('#relRows', SH).insertAdjacentHTML('beforeend', relRow({}, S.ocs.filter(function (x) { return x.id !== draftOc.id; }))); break;
      case 'add-tl': $('#tlRows', SH).insertAdjacentHTML('beforeend', tlRow({})); break;
      case 'add-cm': $('#cmRows', SH).insertAdjacentHTML('beforeend', cmRow({})); break;
      case 'oc-card': { var oc = S.ocs.filter(function (x) { return x.id === id; })[0]; if (oc) { closeSheet(); setTimeout(function () { newCard({ kind: 'oc', oc: oc }); }, 260); } break; }
      case 'restore-oc': {
        var o2 = S.ocs.filter(function (x) { return x.id === id; })[0], vi = +t.getAttribute('data-i');
        if (!o2 || !o2.versions || !o2.versions[vi]) break;
        confirmSheet('還原版本', '用這個版本取代現在的設定？現在的內容會另外留一個版本。', '還原', function () {
          var cur = clone(o2); delete cur.versions;
          var restored = Object.assign({}, o2.versions[vi].data, { id: o2.id, versions: [{ at: Date.now(), data: cur }].concat(o2.versions).slice(0, 20), updated: Date.now() });
          S.ocs[S.ocs.indexOf(o2)] = restored; persist('ocs'); closeSheet(); render(); setTimeout(function () { openOc(o2.id); }, 260); toast('已還原');
        });
        break;
      }
      case 'del-oc': confirmSheet('刪除 OC', '確定刪除這個 OC？設定、時間軸和版本紀錄都會一起刪除。', '刪除', function () { var o3 = S.ocs.filter(function (x) { return x.id === id; })[0]; if (o3 && o3.img) img.del(o3.img); S.ocs = S.ocs.filter(function (x) { return x.id !== id; }); persist('ocs'); closeSheet(); render(); toast('已刪除'); }); break;
      case 'sw': t.setAttribute('aria-checked', t.getAttribute('aria-checked') !== 'true'); break;
      case 'exp-share': expShare(); break;
      case 'exp-dl': expDownload(); break;
    }
  });
  // 卡片編輯器：打字時即時更新預覽
  SH.addEventListener('input', function (e) {
    if (!ed) return;
    if (e.target.closest('#flist') || e.target.name === 'ctitle' || e.target.name === 'csub') { readFields(); paintCard(); }
  });
  // 搜尋
  var qT = 0;
  V.addEventListener('input', function (e) {
    if (e.target.getAttribute('data-act-input') !== 'q') return;
    S.prefs.q = e.target.value;
    clearTimeout(qT);
    qT = setTimeout(function () { var pos = e.target.selectionStart; render(); var inp = $('[data-act-input="q"]', V); if (inp) { inp.focus(); try { inp.setSelectionRange(pos, pos); } catch (er) {} } }, 220);
  });
  SC.addEventListener('click', closeSheet);
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (SH.classList.contains('on')) closeSheet(); else if (window.AnimaStudio && AnimaStudio.isOpen()) AnimaStudio.back(); }
    if ((e.key === 'Enter' || e.key === ' ') && e.target.classList && e.target.classList.contains('homecard')) { e.preventDefault(); e.target.click(); }
  });

  // ---------- 開始 ----------
  // 給主題工作室用的介面
  window.AnimaApp = {
    R: R, esc: esc, today: today, toast: toast,
    look: function () { return S.look; },
    setLook: function (L) { S.look = L; persist('look'); },
    saveLook: function () { persist('look'); },
    applyLook: applyLook,
    /** 小窩（os/den/nest-app.mjs）用的：現在的主題、換到舊畫面的哪一頁、資料庫被別處改過就重讀那一格、把匯出入的整份資料放回來 */
    current: function () { return { t: curTheme, def: R.getAttribute('data-wkdef') === '1' }; },
    tab: function (t) { setTab(t); },
    reload: function (key) { return kv.get(key).then(function (v) { if (v === undefined || v === null || !(key in S)) return; if (key === 'look') { S.look = AL.norm(v); applyLook(); } else if (key === 'profile' || key === 'prefs') S[key] = Object.assign(S[key], v); else if (Array.isArray(v)) S[key] = v; if (window.AnimaNest && !AnimaNest.showing()) return; render(); }); },
    refreshView: function () { render(); },
    openSheet: openSheet, closeSheet: closeSheet, sheetOpen: function () { return SH.classList.contains('on'); },
    confirmSheet: function (title, msg, ok, fn) { confirmSheet(title, msg, ok, fn); },
    download: function (name, text) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name;
      document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000); toast('已匯出');
    },
    pickJson: function (cb) {
      JSONF.value = '';
      JSONF.onchange = function () {
        var f = JSONF.files && JSONF.files[0]; if (!f) return;
        if (f.size > 2000000) { toast('檔案太大，不像是主題檔'); return; }
        var rd = new FileReader();
        rd.onload = function () { var d = null; try { d = JSON.parse(rd.result); } catch (e) { d = null; } if (!d) toast('讀不懂這個檔案'); cb(d); };
        rd.readAsText(f);
      };
      JSONF.click();
    }
  };

  load().then(function () {
    var t = S.prefs.tab || 'home';
    applyLook();
    paintTabs(t);
    if (!window.AnimaNest) render(true);
    window.AnimaApp.ready = true; window.dispatchEvent(new CustomEvent('anima:ready'));
  });
})();
