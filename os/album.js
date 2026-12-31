/* 相簿 WARMTH ALBUM（os/Album.html）——主程式
 *
 * 五個分頁：照片（主介面＋全部照片依年／月／日）、相冊（自訂相冊、巢狀子相冊、智慧分類、角色相冊、系統相冊）、
 * 回憶（今日回憶、去年今日、本月回顧、年度相冊、角色互動回顧、回憶時間軸）、創作（電子相冊書、相冊主題、桌面小工具、拼圖）、
 * 管理（空間、匯入、重複照片、最近刪除、私密相冊、批次管理、匯出、雲端、相簿商店）。
 * 照片檢視器、AI 相簿助手也在這裡；編輯器、電子書、拼圖、桌面小工具在 album-studio.js（共用 window.AL）。
 * 資料：album-store.js（window.WarmthAlbum，IndexedDB）。照片只存在這台裝置。
 */
(function () {
  'use strict';
  var DB = window.WarmthAlbum, W = window.WOS || null;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  var WK = ['日', '一', '二', '三', '四', '五', '六'];
  function ymd(t) { var d = new Date(t); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function md(t) { var d = new Date(t); return (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日'; }
  function ymdZh(t) { var d = new Date(t); return d.getFullYear() + '年' + (d.getMonth() + 1) + '月' + d.getDate() + '日'; }
  function hm(t) { var d = new Date(t), h = d.getHours(); return (h < 12 ? '上午 ' : '下午 ') + ((h % 12) || 12) + ':' + pad(d.getMinutes()); }
  function size(n) { return n > 1073741824 ? (n / 1073741824).toFixed(2) + ' GB' : n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB'; }
  function season(m) { return m === 11 || m <= 1 ? '冬日' : m <= 4 ? '春日' : m <= 7 ? '夏日' : '秋日'; }
  var MZH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
  function hue(s) { var h = 0; s = String(s || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0; return h % 360; }
  function lastCh(n) { var a = Array.from(String(n || '？')); return a[a.length - 1] || '？'; }
  function vib(n) { try { navigator.vibrate && navigator.vibrate(n || 6); } catch (e) { /* 略過 */ } }

  // ---------- 圖示 ----------
  var I = {
    back: 'M15 6l-6 6 6 6', plus: 'M12 5v14M5 12h14', search: 'M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM20 20l-4-4', spark: 'M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM18 15l.9 2.1L21 18l-2.1.9L18 21l-.9-2.1L15 18l2.1-.9z',
    photo: 'M4 6.5h16v11H4zM4 15l4.5-4.5 4 4 2.5-2.5L20 17M15.5 9.5h.01', album: 'M5 4.5h11a2 2 0 0 1 2 2v13H7a2 2 0 0 1-2-2zM18 7.5h1.5v13H8.5M8.5 4.5v12', mem: 'M12 7.5v4.8l3 1.8M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z',
    create: 'M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10zM14 7l3 3', manage: 'M4 7h10M18 7h2M4 17h4M12 17h8M16 4.5v5M10 14.5v5',
    heart: 'M12 20.3s-7.4-4.6-7.4-10.1A4.2 4.2 0 0 1 12 7.6a4.2 4.2 0 0 1 7.4 2.6c0 5.5-7.4 10.1-7.4 10.1z', star: 'M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6L3.3 9.3l6.1-.7z',
    share: 'M12 15V4M8 8l4-4 4 4M5 13v6h14v-6', edit: 'M4 20l4.5-1 10-10a2.1 2.1 0 0 0-3-3l-10 10zM14 7l3 3', info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5.5M12 7.6h.01',
    trash: 'M5 7h14M10 7V5h4v2M7 7l1 13h8l1-13', x: 'M6 6l12 12M18 6L6 18', check: 'M5 12.5l4.5 4.5L19 7', lock: 'M6.5 11h11v9h-11zM8.5 11V8a3.5 3.5 0 0 1 7 0v3',
    clock: 'M12 7.5v4.8l3 1.8M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z', eye: 'M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    copy: 'M8 8h11v11H8zM5 16V5h11', move: 'M4 12h13M13 7l5 5-5 5', down: 'M12 4v11M7 10l5 5 5-5M5 20h14', book: 'M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5zM12 6.5v13',
    person: 'M12 4a4 4 0 1 1 0 8 4 4 0 0 1 0-8zM4.5 20.5a7.5 7.5 0 0 1 15 0', chat: 'M4 12a8 8 0 1 1 3.3 6.5L4 19.5l1-3.4A8 8 0 0 1 4 12z', game: 'M7 9h10a4 4 0 0 1 0 8c-1.5 0-2.3-1-3-2h-4c-.7 1-1.5 2-3 2a4 4 0 0 1 0-8zM8 11.5v3M6.5 13h3M15.5 12h.01M17 14h.01',
    plane: 'M3 13l7-1.5L14 4h2l-2 7.5 5 .5 1.5-2H22l-1.5 3.5L22 17h-1.5L19 15l-5 .5 2 7.5h-2l-4-7.5L3 14z', gift: 'M4 10h16v4H4zM6 14h12v6H6zM12 10v10M12 10c-2-4-6-4-6-1.5S10 10 12 10zm0 0c2-4 6-4 6-1.5S14 10 12 10z',
    shirt: 'M8 4l4 2 4-2 4 4-3 2v10H7V10L4 8z', brush: 'M14 4l6 6-8 8H6v-6zM6 18l-2 2', pol: 'M5 4h14v16H5zM7 6h10v9H7z', film: 'M5 3h14v18H5zM5 7h2M5 11h2M5 15h2M17 7h2M17 11h2M17 15h2M9 7h6v10H9z',
    wall: 'M7 3h10a1.5 1.5 0 0 1 1.5 1.5v15A1.5 1.5 0 0 1 17 21H7a1.5 1.5 0 0 1-1.5-1.5v-15A1.5 1.5 0 0 1 7 3zM5.5 15l4-4 3 3 2-2 4 4',
    dup: 'M8 8h11v11H8zM5 16V5h11M11 13.5h5M13.5 11v5', persp: 'M6 5l12 2 1 11-14 1zM6 5l-.5 4M18 7l.8 3', face: 'M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2M9 9.5v1M15 9.5v1M12 9.5v3.5h-1M9.5 16a4 4 0 0 0 5 0', cloud: 'M7 18a4.5 4.5 0 0 1-.6-9A6 6 0 0 1 18 9.5a4.3 4.3 0 0 1-.5 8.5z', shop: 'M5 8h14l-1 12H6zM9 8a3 3 0 0 1 6 0',
    import: 'M12 4v11M7 10l5 5 5-5M5 20h14', cam: 'M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7z', grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
    theme: 'M12 21a9 9 0 1 1 9-9c0 2.5-2 3.5-4 3.5h-2a2 2 0 0 0-1 3.7c.5.4.5 1.8-2 1.8zM7.5 11h.01M10 7.5h.01M14.5 7.5h.01', more: 'M5 12h.01M12 12h.01M19 12h.01', play: 'M8 5.5v13l10.5-6.5z',
    recent: 'M4 12a8 8 0 1 0 2.3-5.6M4 4v4h4M12 8v4l3 2', sel: 'M5 12.5l4.5 4.5L19 7', stamp: 'M6 18h12M8 18v-3h8v3M12 15V9M9 6a3 3 0 0 1 6 0c0 1.5-1.5 3-3 3S9 7.5 9 6z',
    folder: 'M3.5 6.5h6l2 2h9v10h-17z', sticker: 'M4 4h16v9l-7 7H4zM13 20v-7h7', snow: 'M12 3v18M4.2 7.5l15.6 9M4.2 16.5l15.6-9'
  };
  function ic(k, cls) { return '<svg class="' + (cls || 'ic') + '" viewBox="0 0 24 24" aria-hidden="true"><path d="' + I[k] + '"/></svg>'; }

  // ---------- 分類 ----------
  var SMART = [
    { k: 'char', n: '角色相冊', d: '依 AI 角色自動分類', c: 'rgba(126,140,240,.8)', i: 'person' },
    { k: 'chat', n: '聊天圖片', d: '聊天中收發的圖片', c: 'rgba(98,182,240,.8)', i: 'chat' },
    { k: 'ai', n: 'AI 創作', d: 'AI 生成的插畫與照片', c: 'rgba(181,140,245,.8)', i: 'spark' },
    { k: 'game', n: '遊戲相冊', d: '遊戲截圖與成就紀錄', c: 'rgba(85,208,176,.8)', i: 'game' },
    { k: 'travel', n: '旅行相冊', d: '虛擬旅行與地點紀錄', c: 'rgba(111,195,232,.8)', i: 'plane' },
    { k: 'anniv', n: '紀念日', d: '生日與重要日期', c: 'rgba(242,167,184,.85)', i: 'gift' },
    { k: 'outfit', n: '穿搭圖鑑', d: '角色服裝及換裝紀錄', c: 'rgba(240,185,135,.85)', i: 'shirt' },
    { k: 'paint', n: '繪畫作品', d: '餘溫畫室創作存檔', c: 'rgba(231,199,106,.85)', i: 'brush' },
    { k: 'polaroid', n: '拍立得', d: '復古照片與手寫留言', c: 'rgba(233,217,184,.8)', i: 'pol' },
    { k: 'cg', n: '劇情 CG', d: '已解鎖的劇本插畫', c: 'rgba(156,123,232,.85)', i: 'film' },
    { k: 'wall', n: '桌面壁紙', d: '主題與背景圖片', c: 'rgba(127,168,224,.85)', i: 'wall' },
    { k: 'priv', n: '私人收藏', d: '以密碼鎖定檢視畫面', c: 'rgba(138,147,170,.85)', i: 'lock' }
  ];
  var SMK = {}; SMART.forEach(function (s) { SMK[s.k] = s; });
  // 角色相冊裡的分區（照片的 kind 帶這些）
  var CSEC = [{ k: 'sprite', n: '角色立繪' }, { k: 'expr', n: '表情差分' }, { k: 'daily', n: '日常生活' }, { k: 'travel', n: '旅行紀錄' }, { k: 'outfit', n: '穿搭' }, { k: 'game', n: '共同遊戲' }];
  var KINDS = [['daily', '日常'], ['sprite', '立繪'], ['expr', '表情差分']].concat(SMART.filter(function (s) { return ['char', 'chat', 'ai', 'priv'].indexOf(s.k) < 0; }).map(function (s) { return [s.k, s.n]; }));
  var KN = {}; KINDS.forEach(function (k) { KN[k[0]] = k[1]; }); KN.chat = '聊天圖片'; KN.ai = 'AI 創作';
  // 相冊主題（05）
  var STYLES = [
    ['polaroid', '拍立得相冊', '白色相框、手寫文字、日期印章'], ['film', '暗房膠片', '底片編號、黑色邊框、復古顆粒'], ['scrap', '少女剪貼簿', '蕾絲、貼紙、蝴蝶結、紙膠帶'], ['gallery', '極簡藝廊', '留白、無框照片、雜誌式排版'],
    ['vintage', '復古收藏冊', '皮革封面、乾燥花、泛黃紙張'], ['holo', '全息記憶庫', '透明玻璃、霓虹光線、全息投影'], ['rose', '黑薔薇相冊', '暗紅薔薇、黑色蕾絲、銀色裝飾'], ['star', '星空記憶冊', '星座連線、月相、夜空粒子']
  ];
  var STN = {}; STYLES.forEach(function (s) { STN[s[0]] = s; });

  // ---------- 狀態 ----------
  var S = { tab: 'photos', zoom: 'day', P: [], A: [], PR: {}, CH: [], sel: null, ready: false };
  var CTX = {};   // 每個照片格的照片順序（打開檢視器用）
  // 先過濾相簿的顯示資料，涵蓋自訂封面、重複照片、角色及最近刪除的批次操作。
  function allowedPhoto(p) { return !!p && (!p.priv || DB.isUnlocked()); }
  function albumRows(rows) {
    S.lockedTrash = !DB.isUnlocked() && rows.some(function (p) { return p.priv && p.del; });
    return DB.isUnlocked() ? rows : rows.filter(allowedPhoto);
  }
  function vis(p) { return !p.del && !p.priv; }
  function photos() { return S.P.filter(vis).sort(function (a, b) { return b.at - a.at; }); }
  function inKind(p, k) {
    if (k === 'char') return p.chars.length > 0;
    if (k === 'ai') return p.ai || p.kind.indexOf('ai') >= 0;
    if (k === 'chat') return p.src === 'chat' || p.kind.indexOf('chat') >= 0;
    return p.kind.indexOf(k) >= 0;
  }
  function inAlbum(p, id, deep) {
    if (p.albums.indexOf(id) >= 0) return true;
    if (!deep) return false;
    return S.A.some(function (a) { return a.parent === id && inAlbum(p, a.id, true); });
  }
  function albumPhotos(id, deep) { return S.P.filter(function (p) { return !p.del && inAlbum(p, id, deep) && (!p.priv || DB.isUnlocked()); }).sort(function (a, b) { return a.at - b.at; }); }
  function albumOf(id) { return S.A.find(function (a) { return a.id === id; }) || null; }
  function charOf(id) { return S.CH.find(function (c) { return c.id === id; }) || null; }
  function charPhotos(id) { return S.P.filter(function (p) { return vis(p) && p.chars.some(function (c) { return c.id === id; }); }).sort(function (a, b) { return b.at - a.at; }); }
  function charColors(c) { var h = hue((c.name || '') + c.id); return { bg: 'hsl(' + h + ',34%,62%)', ink: 'hsl(' + h + ',40%,14%)' }; }

  // ---------- 小提示 ----------
  var toastT = 0;
  function toast(t, act) {
    var el = $('#al-toast');
    el.innerHTML = '<span>' + esc(t) + '</span>' + (act ? '<button type="button">' + esc(act.n) + '</button>' : '');
    if (act) el.querySelector('button').onclick = function () { el.classList.remove('on'); act.go(); };
    el.classList.add('on');
    clearTimeout(toastT); toastT = setTimeout(function () { el.classList.remove('on'); }, act ? 4200 : 2300);
  }

  // ---------- 縮圖延遲載入 ----------
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { io.unobserve(e.target); fill(e.target); } });
  }, { rootMargin: '300px 0px' }) : null;
  function fill(el) {
    var id = el.getAttribute('data-t') || el.getAttribute('data-bg'), w = el.getAttribute('data-w') || 't';
    if (!id || el.__released || !el.isConnected || privacyGate || !allowedPhoto(DB.byId(id))) return;
    // Windowed tiles own their object URLs. Do not keep every old thumbnail
    // alive in the album-wide cache after scrolling through the collection.
    const own=w==='t' && el.closest('.al-window') && DB.previewBlob;
    (own?DB.previewBlob(id,w):DB.url(id,w)).then(function (asset) {
      if (!asset || el.__released || !el.isConnected || privacyGate || !albumCurrent() || !allowedPhoto(DB.byId(id))) return;
      const u=own?(el.__tileURL=URL.createObjectURL(asset)):asset;
      if (el.tagName === 'IMG') { el.onload = function () { el.classList.add('ld'); }; el.src = u; }
      else el.style.backgroundImage = 'url("' + u + '")';
    }).catch(function () { /* A removed or unreadable thumbnail keeps its colour tile. */ });
  }
  function hydrate(root) { $$('[data-t],[data-bg]', root).forEach(function (el) { if (el.__h) return; el.__h = 1; if (io) io.observe(el); else fill(el); }); }
  function bg(id, w) { return id ? ' data-bg="' + esc(id) + '"' + (w ? ' data-w="' + w + '"' : '') : ''; }

  // ---------- 照片格 ----------
  function thumb(p, ctx) {
    var sel = S.sel && S.sel.ids.has(p.id);
    return '<button type="button" class="th' + (sel ? ' sel' : '') + '" style="--c:' + esc(p.col || '#1A2440') + '" data-a="open" data-id="' + esc(p.id) + '" data-ctx="' + esc(ctx) + '" aria-label="' + esc(md(p.at) + ' ' + hm(p.at) + (p.note ? '，' + p.note : '')) + '">' +
      (p.video ? '' : '<img alt="" data-t="' + esc(p.id) + '">') +
      (p.video ? '<span class="vd">▶ 影片</span>' : p.raw ? '<span class="vd raw">' + esc(String(p.type || '').replace(/^\w+\//, '').toUpperCase() || 'RAW') + '</span>' : '') +
      (p.ai ? '<span class="ai">AI</span>' : '') +
      '<span class="b">' + (p.fav ? '<svg viewBox="0 0 24 24"><path d="' + I.heart + '"/></svg>' : '') + (p.stars ? '<svg viewBox="0 0 24 24"><path d="' + I.star + '"/></svg>' : '') + '</span>' +
      '<span class="ck"><svg viewBox="0 0 24 24"><path d="' + I.check + '"/></svg></span></button>';
  }
  // Keep gallery order separate from mounted tiles. A single date can
  // contain thousands of photos, so split long groups as well as long lists.
  function virtualGrid(ctx, cols, zoom) {
    return '<div class="al-window" data-set="' + esc(ctx) + '" data-cols="' + cols +
      '" data-group="' + (zoom || '') + '"><i class="al-measure" aria-hidden="true"></i></div>';
  }
  const windows = new Map();
  function releaseTiles(node) {
    for (const img of node.querySelectorAll('[data-t],[data-bg]')) {
      io?.unobserve(img);
      img.__released = true;
      if (img.__tileURL) {
        URL.revokeObjectURL(img.__tileURL);
        img.__tileURL = '';
      }
    }
  }
  function detachGrids(root) {
    for (const [host,view] of windows) if (!root || root.contains(host)) {
      view.destroy();
      windows.delete(host);
    }
    if (root) releaseTiles(root);
  }
  function attachGrids(root, scrollTop) {
    const hosts = $$('.al-window',root);
    for (const host of hosts) windows.set(host,mountGrid(root,host));
    if (scrollTop) root.scrollTop = scrollTop;
    for (const host of hosts) windows.get(host).paint();
  }
  function mountGrid(root,host) {
    const ctx=host.dataset.set, zoom=host.dataset.group, cols=+host.dataset.cols;
    const ids=CTX[ctx], bands=[], nodes=new Map(), probe=host.firstElementChild;
    const gap=3, step=4*cols, trash=!!host.closest('[data-key="sys:trash"]');
    const item=i=>DB.byId(ids[i]);
    function group(start,end) {
      for (let i=start;i<end;i+=step) {
        bands.push({start:i,end:Math.min(end,i+step),first:i===start,last:i+step>=end,
          count:end-start,header:!!zoom && i===start});
      }
    }
    if (zoom) {
      let key, first=0;
      for (let i=0;i<ids.length;i++) {
        const date=new Date(item(i)?.at);
        const part=zoom==='year'?date.getFullYear():zoom==='month'?
          date.getFullYear()*12+date.getMonth():date.toDateString();
        if (i && part!==key) { group(first,i); first=i; }
        key=part;
      }
      group(first,ids.length);
    } else group(0,ids.length);
    function locate(y) {
      let lo=0,hi=bands.length;
      while(lo<hi) {
        const mid=(lo+hi)>>>1;
        if(bands[mid].bottom<=y)lo=mid+1;else hi=mid;
      }
      return lo;
    }
    let width=0,heading=0,frame=0,dead=false;
    function top() {
      const rect=root.getBoundingClientRect();
      return (rect.top-host.getBoundingClientRect().top)/(rect.height/root.offsetHeight||1);
    }
    function layout() {
      const w=host.clientWidth,h=probe.offsetHeight;
      if(!w || (w===width && h===heading))return;
      const y=width?top():-1;
      const anchor=y>=0 && bands[locate(y)];
      const offset=anchor?(y-anchor.top)/(anchor.bottom-anchor.top):0;
      width=w;heading=h;
      const pitch=(w+gap)/cols;
      let next=0;
      for (const b of bands) {
        b.top=next;
        next+=Math.ceil((b.end-b.start)/cols)*pitch+(b.header?h:0)-(b.last?gap:0);
        b.bottom=next;
      }
      host.style.height=next+'px';
      host.style.setProperty('--al-tile',(pitch-gap)+'px');
      for(const [band,node] of nodes)node.style.top=band.top+'px';
      if(anchor)root.scrollTop+=anchor.top+offset*(anchor.bottom-anchor.top)-y;
    }
    function create(b) {
      const box=document.createElement('div');
      box.className='al-band'+(b.first?' first':'')+(b.last?' last':'');
      box.style.top=b.top+'px';
      const html=[];
      if (b.header && item(b.start)) html.push(groupTitle(item(b.start),b.count,zoom));
      html.push('<div class="grid" style="--cols:'+cols+'">');
      for(let i=b.start;i<b.end;i++) {
        const p=item(i);
        // Do not draw stale metadata between a lock or deletion and refresh.
        if (allowedPhoto(p) && !!p.del===trash) html.push(thumb(p,ctx));
        else html.push('<span aria-hidden="true"></span>');
      }
      html.push('</div>');
      box.innerHTML=html.join('');
      let next=probe.nextElementSibling;
      while(next && next.__from<b.start)next=next.nextElementSibling;
      box.__from=b.start;
      host.insertBefore(box,next);
      nodes.set(b,box);
      hydrate(box);
    }
    function paint() {
      if(dead || albumRetired || privacyGate || !host.isConnected)return;
      layout();
      if(!width)return;
      const y=top(), first=locate(y-300), end=y+root.clientHeight+300;
      const active=document.activeElement;
      for(const [b,box] of nodes) {
        if((b.bottom<=y-300 || b.top>=end) && !box.contains(active)) {
          releaseTiles(box);
          box.remove();
          nodes.delete(b);
        }
      }
      for(let i=first;i<bands.length && bands[i].top<end;i++)if(!nodes.has(bands[i]))create(bands[i]);
    }
    function schedule() {
      if (!dead && !frame && albumVisible && !privacyGate)
        frame=requestAnimationFrame(()=>{frame=0;paint();});
    }
    // When a focused tile is kept outside the window, Tab must still move
    // to its true neighbour instead of jumping across the unmounted range.
    function tab(e) {
      if (e.key!=='Tab' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented)return;
      const button=e.target.closest('.th');
      if(!button)return;
      const i=ids.indexOf(button.dataset.id)+(e.shiftKey?-1:1);
      if(i<0 || i>=ids.length)return;
      const b=bands.find(row=>row.end>i);
      if(!nodes.has(b)) {
        root.scrollTop+=b.top-top();
        paint();
      }
      const dest=nodes.get(b)?.querySelector('.grid')?.children[i-b.start];
      if(dest?.matches('.th')) { e.preventDefault();dest.focus(); }
    }
    layout();
    root.addEventListener('scroll',schedule,{passive:true});
    host.addEventListener('keydown',tab);
    host.addEventListener('focusout',schedule);
    const ro=typeof ResizeObserver!=='undefined' ? new ResizeObserver(schedule) : null;
    if(ro){ro.observe(root);ro.observe(probe);}
    else window.addEventListener('resize',schedule);
    function drop() {
      cancelAnimationFrame(frame);frame=0;
      for(const box of nodes.values()){releaseTiles(box);box.remove();}
      nodes.clear();
    }
    return {ids,trash,paint,schedule,drop,destroy(){
      dead=true;cancelAnimationFrame(frame);ro?.disconnect();
      if(!ro)window.removeEventListener('resize',schedule);
      root.removeEventListener('scroll',schedule);
      host.removeEventListener('keydown',tab);
      host.removeEventListener('focusout',schedule);
      if(CTX[ctx]===ids) delete CTX[ctx];
      releaseTiles(host);
      nodes.clear();
    }};
  }
  function groupTitle(p0, count, zoom) {
    var d = new Date(p0.at), t = zoom === 'year' ? d.getFullYear() + ' 年' : zoom === 'month' ? d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月' : md(p0.at) + ' · 星期' + WK[d.getDay()];
    var sub = zoom === 'day' && (S.PR.days || {})[ymd(p0.at)] && S.PR.days[ymd(p0.at)].t ? S.PR.days[ymd(p0.at)].t + ' · ' : '';
    return '<div class="grp"><b>' + esc(t) + '</b><small>' + esc(sub) + count + ' 張</small></div>';
  }
  function grid(list, ctx, cols) {
    CTX[ctx] = list.map(function (p) { return p.id; });
    if (list.length>160 && !ctx.startsWith('dup')) return virtualGrid(ctx,cols || 4);
    return '<div class="grid" style="--cols:' + (cols || 4) + '">' + list.map(function (p) { return thumb(p, ctx); }).join('') + '</div>';
  }
  function grouped(list, ctx, zoom) {
    CTX[ctx] = list.map(function (p) { return p.id; });
    var key = zoom === 'year' ? function (p) { return new Date(p.at).getFullYear() + ''; } : zoom === 'month' ? function (p) { var d = new Date(p.at); return d.getFullYear() + '-' + d.getMonth(); } : function (p) { return ymd(p.at); };
    var cols = zoom === 'year' ? 7 : zoom === 'month' ? 5 : 4, out = '', cur = null, buf = [];
    if (list.length>160) return virtualGrid(ctx,cols,zoom);
    function flush() {
      if (!buf.length) return;
      out += groupTitle(buf[0],buf.length,zoom) + '<div class="grid" style="--cols:' + cols + '">' + buf.map(function (p) { return thumb(p, ctx); }).join('') + '</div>';
      buf = [];
    }
    list.forEach(function (p) { var k = key(p); if (k !== cur) { flush(); cur = k; } buf.push(p); });
    flush();
    return out;
  }

  // ============================================================
  // 01｜主介面（照片）
  // ============================================================
  function tabPhotos() {
    var now = new Date(), all = photos(), m = now.getMonth();
    var month = all.filter(function (p) { var d = new Date(p.at); return d.getFullYear() === now.getFullYear() && d.getMonth() === m; });
    var feat = month.filter(function (p) { return p.fav || p.stars; }).concat(month).concat(all.filter(function (p) { return p.fav; })).concat(all);
    var seen = {}; feat = feat.filter(function (p) { if (seen[p.id] || p.video || p.noMem) return false; seen[p.id] = 1; return true; }).slice(0, 3);
    var heroN = month.length || all.length;
    var h = '<div class="top"><button class="ib" data-a="home" aria-label="回主畫面">' + ic('back') + '</button><span class="sp"></span>' +
      '<button class="ib" data-a="search" aria-label="智慧搜尋">' + ic('search') + '</button>' +
      '<button class="ib" data-a="ai" aria-label="AI 相簿助手">' + ic('spark') + '</button>' +
      (all.length ? '<button class="ib" data-a="selmode" aria-label="選取">' + ic('sel') + '</button>' : '') +
      '<button class="ib" data-a="import" aria-label="新增照片">' + ic('plus') + '</button></div>' +
      '<div class="ph-h"><div><div class="date">' + md(now) + ' · 星期' + WK[now.getDay()] + '</div><h1 class="h1">相簿</h1></div><button class="pill pri up" data-a="import">' + ic('import') + '上傳照片</button></div>';
    if (!all.length) {
      return h + '<div class="empty gl iri"><b>這裡還沒有照片</b><p>從手機相簿或檔案挑照片（可以一次選很多張），或把相機拍的、聊天裡的圖片收進來。<br>照片存在這台裝置；到「管理 › 雲端相簿」開啟後會備份到你的帳號。</p><div class="row">' +
        '<button class="pill pri" data-a="import">' + ic('plus') + '從裝置加入</button><button class="pill" data-a="impCam">' + ic('cam') + '相機膠卷</button><button class="pill" data-a="impChat">' + ic('chat') + '聊天圖片</button></div></div>' +
        '<div class="h2"><b>智慧分類</b><small>加入照片時選分類，或交給 AI 助手整理</small></div>' + smartGrid();
    }
    h += '<button class="hero" data-a="playHero" aria-label="播放精選回憶">' +
      '<span class="bgs' + (feat.length < 3 ? ' one' : '') + '">' + (feat.length < 3 ? '<i' + bg(feat[0] && feat[0].id, 'f') + '></i>' : feat.map(function (p) { return '<i' + bg(p.id) + '></i>'; }).join('')) + '</span>' +
      (m === 11 || m <= 1 ? '<canvas class="snow" aria-hidden="true"></canvas>' : '') +
      '<span class="tx"><span class="kick">Featured · ' + now.getFullYear() + '</span><b>' + MZH[m] + '月的' + season(m) + '記憶</b><span>精選回憶 · ' + heroN + ' 張照片</span></span>' +
      '<span class="play">' + '<svg viewBox="0 0 24 24"><path d="' + I.play + '"/></svg></span></button>';
    // 四個常用相冊
    var Q = [
      { n: '角色收藏', l: all.filter(function (p) { return p.chars.length; }), c: 'rgba(126,140,240,.35)', i: 'person', go: 'smart:char' },
      { n: '日常碎片', l: all.filter(function (p) { return !p.kind.length || p.kind.indexOf('daily') >= 0; }), c: 'rgba(174,200,245,.3)', i: 'photo', go: 'smart:daily' },
      { n: '紀念相冊', l: all.filter(function (p) { return p.kind.indexOf('anniv') >= 0; }), c: 'rgba(242,167,184,.35)', i: 'gift', go: 'smart:anniv' },
      { n: '旅行紀錄', l: all.filter(function (p) { return p.kind.indexOf('travel') >= 0; }), c: 'rgba(111,195,232,.35)', i: 'plane', go: 'smart:travel' }
    ];
    h += '<div class="quick">' + Q.map(function (q) {
      return '<button class="qa gl" style="--c1:' + q.c + '" data-a="go" data-go="' + q.go + '"><span class="bg"' + bg(q.l[0] && q.l[0].id) + '></span>' + ic(q.i) + '<b>' + q.n + '</b><small class="num">' + q.l.length + ' 張</small></button>';
    }).join('') + '</div>';
    h += '<div class="h2" style="align-items:center"><b>所有照片</b><span class="seg" role="group" aria-label="排列">' +
      [['year', '年'], ['month', '月'], ['day', '日']].map(function (z) { return '<button data-a="zoom" data-z="' + z[0] + '" aria-pressed="' + (S.zoom === z[0]) + '">' + z[1] + '</button>'; }).join('') + '</span></div>';
    h += grouped(all, 'all', S.zoom);
    h += '<div style="padding:18px 0;text-align:center;font-size:12px;color:var(--dim)" class="num">' + all.length + ' 張照片' + (S.P.filter(function (p) { return p.video && vis(p); }).length ? '（含影片）' : '') + '</div>';
    return h;
  }

  // ============================================================
  // 02／03／04｜相冊
  // ============================================================
  function smartGrid() {
    var all = S.P.filter(function (p) { return !p.del; });
    return '<div class="smart">' + SMART.map(function (s) {
      var l = s.k === 'priv' ? [] : all.filter(function (p) { return !p.priv && inKind(p, s.k); });
      var n = s.k === 'priv' ? all.filter(function (p) { return p.priv; }).length : l.length;
      return '<button class="sm" style="--c1:' + s.c + '" data-a="go" data-go="smart:' + s.k + '"><span class="bg"' + bg(l[0] && l[0].id) + '></span>' + ic(s.i) +
        '<span class="n">' + (s.k === 'priv' ? ic('lock').replace('class="ic"', 'class="ic" style="position:static;width:15px;height:15px"') : n) + '</span><b>' + s.n + '</b><small>' + s.d + '</small></button>';
    }).join('') + '</div>';
  }
  function albumCard(a) {
    var l = albumPhotos(a.id, true), cov = a.cover && S.P.some(function (p) { return p.id === a.cover && !p.del && allowedPhoto(p); }) ? a.cover : (l[l.length - 1] && l[l.length - 1].id);
    var subs = S.A.filter(function (x) { return x.parent === a.id; }).length;
    return '<button class="abk" data-a="go" data-go="album:' + a.id + '"><span class="cv"><i' + bg(l[1] && l[1].id) + '></i><i' + bg(l[2] && l[2].id) + '></i><i' + bg(cov) + '></i></span>' +
      '<b>' + esc(a.n) + '</b><small class="num">' + l.length + ' 張' + (subs ? ' · ' + subs + ' 本子相冊' : '') + ' · ' + esc(STN[a.style] ? STN[a.style][1] : '極簡藝廊') + '</small></button>';
  }
  function charCards() {
    var cs = allChars();
    if (!cs.length) return '<p class="muted" style="font-size:13px;margin:0 4px">還沒有角色。在聊天裡建立角色，或匯入照片時標記是和誰的照片。</p>';
    return '<div class="chars">' + cs.map(function (c) {
      var l = charPhotos(c.id), co = charColors(c);
      return '<button class="chc gl" data-a="go" data-go="char:' + esc(c.id) + '" style="--cbg:' + co.bg + ';--cink:' + co.ink + '"><span class="av" data-av="' + esc(c.avatar || '') + '">' + esc(lastCh(c.name)) + '</span>' +
        '<b>' + esc(c.name) + '的相冊</b><small class="num">' + l.length + ' 張照片</small><span class="strip">' + [0, 1, 2].map(function (i) { return '<i' + bg(l[i] && l[i].id) + '></i>'; }).join('') + '</span></button>';
    }).join('') + '</div>';
  }
  function tabAlbums() {
    var tops = S.A.filter(function (a) { return !a.parent && a.kind !== 'char'; });
    var all = S.P.filter(function (p) { return !p.del && !p.priv; });
    var del = S.P.filter(function (p) { return p.del; });
    var sys = [
      ['fav', '我的最愛', '愛心收藏與星級標記', all.filter(function (p) { return p.fav || p.stars; }).length, '#F27A9B', '#9C3A5A', 'heart'],
      ['recentAdd', '最近新增', '最新匯入的圖片', all.filter(function (p) { return Date.now() - p.added < 30 * DB.DAY; }).length, '#6FB4FF', '#3B5BB8', 'import'],
      ['recentView', '最近瀏覽', '保留圖片瀏覽紀錄', all.filter(function (p) { return p.viewed; }).length, '#8FD6C3', '#2F7A6A', 'eye'],
      ['dups', '重複照片', '偵測相同或相似圖片', '', '#B58CF5', '#5B3FA8', 'dup'],
      ['private', '私密相冊', '密碼解鎖', DB.isUnlocked() ? S.P.filter(function (p) { return p.priv && !p.del; }).length : '', '#8A93AA', '#3A4256', 'lock'],
      ['trash', '最近刪除', '保留 30 天，可提前清除', del.length, '#FF9AAE', '#8A3A4A', 'trash']
    ];
    return '<div class="top"><button class="ib" data-a="home" aria-label="回主畫面">' + ic('back') + '</button><span class="sp"></span>' +
      '<button class="ib" data-a="search" aria-label="智慧搜尋">' + ic('search') + '</button><button class="ib" data-a="newAlbum" aria-label="新增相冊">' + ic('plus') + '</button></div>' +
      '<div style="margin:14px 4px 0"><div class="kick">Albums</div><h1 class="h1">相冊</h1></div>' +
      '<div class="h2"><b>我的相冊</b><button data-a="newAlbum">＋ 新增相冊</button></div>' +
      (tops.length ? '<div class="alist">' + tops.map(albumCard).join('') + '</div>' : '<button class="empty gl" data-a="newAlbum" style="display:block;width:100%;margin:0"><b style="font-size:15px">建立第一本相冊</b><p style="margin:6px 0 0">可以命名、換封面、選主題，裡面還能再放子相冊。</p></button>') +
      '<div class="h2"><b>角色專屬相冊</b><small>每位角色一個獨立空間</small></div>' + charCards() +
      '<div class="h2"><b>智慧分類</b><small>自動整理</small></div>' + smartGrid() +
      '<div class="h2"><b>其他</b></div><div class="sys gl">' + sys.map(function (r) {
        return '<button class="row" data-a="go" data-go="sys:' + r[0] + '" style="--c1:' + r[4] + ';--c2:' + r[5] + '"><span class="ico">' + ic(r[6]) + '</span><span class="t"><b>' + r[1] + '</b><small>' + r[2] + '</small></span><span class="v num">' + r[3] + '</span>' + ic('back', 'chev').replace('d="M15 6l-6 6 6 6"', 'd="M9 6l6 6-6 6"') + '</button>';
      }).join('') + '</div>';
  }

  // ---------- 推入頁 ----------
  var stack = [];
  function push(key, opts) {
    var el = document.createElement('section');
    el.className = 'pg'; el.setAttribute('data-key', key);
    $('#al-stack').appendChild(el);
    var pg = { key: key, el: el, opts: opts || {} };
    stack.push(pg);
    renderPage(pg);
    if (stack.at(-1)!==pg) return pg;
    if (stack.length>1) {
      const previous=stack[stack.length-2].el;
      previous.classList.add('under');
      previous.inert=true;
    }
    requestAnimationFrame(function () { requestAnimationFrame(function () {
      if (el.isConnected && stack.includes(pg)) el.classList.add('on');
    }); });
    // Prompt once for this visit. Repainting a page after a store update
    // must never bring back a PIN which was explicitly dismissed.
    if (key==='sys:private' && !DB.isUnlocked()) {
      const epoch=pinEpoch;
      setTimeout(()=>{
        if (stack.at(-1)===pg && epoch===pinEpoch && !privacyGate && !DB.isUnlocked()) pinPad();
      },50);
    }
    nav();
    return pg;
  }
  function pop() {
    var pg = stack.pop();
    if (!pg) return false;
    ++pinEpoch;
    if (activePin) activePin.close();
    if (S.sel) endSel();
    pg.el.inert=true;
    pg.el.classList.remove('on');
    detachGrids(pg.el);
    setTimeout(function () { pg.el.remove(); }, 520);
    if (stack.length) {
      const previous=stack.at(-1);
      previous.el.inert=false;
      previous.el.classList.remove('under');
      renderPage(previous);
    }
    nav();
    return true;
  }
  function renderPage(pg) {
    var st = pg.el.scrollTop, h = PAGES[pg.key.split(':')[0]](pg.key.slice(pg.key.indexOf(':') + 1), pg);
    if (h == null) { pop(); return; }
    detachGrids(pg.el);
    pg.el.innerHTML = h;
    attachGrids(pg.el,st);
    hydrate(pg.el); avatars(pg.el);
  }
  function pageTop(extra) { return '<div class="top"><button class="ib" data-a="back" aria-label="上一頁">' + ic('back') + '</button><span class="sp"></span>' + (extra || '') + '</div>'; }
  function selBtn(n) { return n ? '<button class="ib" data-a="selmode" aria-label="選取">' + ic('sel') + '</button>' : ''; }

  var PAGES = {
    album: function (id) {
      var a = albumOf(id);
      if (!a) return null;
      var l = albumPhotos(id, false), subs = S.A.filter(function (x) { return x.parent === id; }), st = STN[a.style] ? a.style : 'gallery';
      var path = [], p = a; while (p && p.parent) { p = albumOf(p.parent); if (p) path.unshift(p.n); }
      return pageTop(selBtn(l.length) + '<button class="ib" data-a="albMore" data-id="' + id + '" aria-label="相冊設定">' + ic('more') + '</button>') +
        '<div class="pg-h"><div class="kick">' + esc(path.length ? path.join(' / ') : 'Album') + '</div><h1 class="h1">' + esc(a.n) + '</h1><div class="sub num">' + l.length + ' 張 · ' + esc(STN[st][1]) + (a.at ? ' · 建立於 ' + ymdZh(a.at) : '') + '</div></div>' +
        '<div class="acts"><button class="pill pri" data-a="book" data-id="' + id + '">' + ic('book') + '翻開電子書</button><button class="pill" data-a="addTo" data-id="' + id + '">' + ic('plus') + '加入照片</button><button class="pill" data-a="albStyle" data-id="' + id + '">' + ic('theme') + '主題</button></div>' +
        (subs.length || !a.parent ? '<div class="subs">' + subs.map(function (s) { var sl = albumPhotos(s.id, true); return '<button class="sub" data-a="go" data-go="album:' + s.id + '"><i' + bg(s.cover || (sl[0] && sl[0].id)) + '></i><b>' + esc(s.n) + '</b><small class="num">' + sl.length + ' 張</small></button>'; }).join('') +
          '<button class="sub add" data-a="newAlbum" data-parent="' + id + '"><i>' + ic('plus') + '</i><b>子相冊</b><small>放在這本裡面</small></button></div>' : '') +
        (l.length ? styled(l, st, 'alb:' + id) : '<div class="empty gl"><b>這本還是空的</b><p>從相簿挑照片放進來，或直接從裝置加入。</p><div class="row"><button class="pill pri" data-a="addTo" data-id="' + id + '">挑照片</button><button class="pill" data-a="import" data-album="' + id + '">從裝置加入</button></div></div>');
    },
    smart: function (k) {
      if (k === 'priv') return PAGES.sys('private');
      var s = SMK[k] || { n: k === 'daily' ? '日常碎片' : KN[k] || k, d: '' };
      var l = photos().filter(function (p) { return k === 'daily' ? (!p.kind.length || p.kind.indexOf('daily') >= 0) : inKind(p, k); });
      var extra = '';
      if (k === 'char') extra = '<div class="h2"><b>依角色</b></div>' + charCards();
      if (k === 'chat') extra = '<div class="acts"><button class="pill" data-a="impChat">' + ic('import') + '從聊天收進來</button></div>';
      return pageTop(selBtn(l.length) + '<button class="ib" data-a="import" data-kind="' + k + '" aria-label="加入照片">' + ic('plus') + '</button>') +
        '<div class="pg-h"><div class="kick">Smart Album</div><h1 class="h1">' + esc(s.n) + '</h1><div class="sub">' + esc(s.d) + (s.d ? ' · ' : '') + '<span class="num">' + l.length + '</span> 張</div></div>' + extra +
        (k === 'ai' ? '<p class="muted" style="font-size:12px;margin:12px 4px 0;line-height:1.6">AI 生成的照片一律標示「AI」，不和真實拍攝的照片混在一起看不出來。</p>' : '') +
        (l.length ? '<div style="margin-top:14px">' + grouped(l, 'sm:' + k, 'day') + '</div>' : '<div class="empty gl"><b>還沒有照片</b><p>加入照片時選「' + esc(s.n) + '」，或在照片的資訊裡改分類。</p><button class="pill pri" data-a="import" data-kind="' + k + '">從裝置加入</button></div>');
    },
    char: function (id, pg) {
      var c = charOf(id) || { id: id, name: '角色' }, co = charColors(c), l = charPhotos(id);
      var sec = pg.opts.sec || '', shown = sec ? l.filter(function (p) { return sec === 'daily' ? (p.kind.indexOf('daily') >= 0 || !p.kind.length) : p.kind.indexOf(sec) >= 0; }) : l;
      var last = l[0];
      return '<div class="sky" style="background:radial-gradient(80% 100% at 50% 0%, ' + co.bg + '55, transparent 70%)"></div>' +
        pageTop(selBtn(l.length) + '<button class="ib" data-a="import" data-char="' + esc(id) + '" aria-label="新增照片">' + ic('plus') + '</button>') +
        '<div style="display:flex;align-items:center;gap:14px;margin:16px 4px 0"><span class="chc" style="padding:0;width:auto;background:none;--cbg:' + co.bg + ';--cink:' + co.ink + '"><span class="av" data-av="' + esc(c.avatar || '') + '" style="width:64px;height:64px;border-radius:32px;font-size:24px">' + esc(lastCh(c.name)) + '</span></span>' +
        '<div><div class="kick">Character Album</div><h1 class="h1" style="font-size:24px">' + esc(c.name) + '的相冊</h1><div class="sub muted num" style="font-size:12.5px;margin-top:4px">' + l.length + ' 張照片 · ' + CSEC.filter(function (s) { return l.some(function (p) { return p.kind.indexOf(s.k) >= 0; }); }).length + ' 本相冊' + (last ? ' · 最近更新：' + md(last.added) : '') + '</div></div></div>' +
        '<div class="chips" style="margin-top:16px"><button class="pill' + (!sec ? ' on' : '') + '" data-a="csec" data-sec="">全部</button>' + CSEC.map(function (s) {
          var n = l.filter(function (p) { return s.k === 'daily' ? (p.kind.indexOf('daily') >= 0 || !p.kind.length) : p.kind.indexOf(s.k) >= 0; }).length;
          return '<button class="pill' + (sec === s.k ? ' on' : '') + '" data-a="csec" data-sec="' + s.k + '">' + s.n + ' <span class="num muted">' + n + '</span></button>';
        }).join('') + '</div>' +
        '<div class="acts"><button class="pill pri" data-a="takePhoto" data-id="' + esc(id) + '">' + ic('cam') + '請 TA 拍一張</button><button class="pill" data-a="charPhotos" data-id="' + esc(id) + '">' + ic('import') + '收進 TA 傳過的照片</button>' +
          '<button class="pill" data-a="book" data-char="' + esc(id) + '">' + ic('book') + '做成電子書</button><button class="pill" data-a="playChar" data-id="' + esc(id) + '">' + ic('play') + '互動回顧</button></div>' +
        '<p class="muted" style="font-size:12px;line-height:1.65;margin:8px 4px 0">可以替照片寫日記、讓 TA 留言、拿一張照片去聊天裡和 TA 討論。只有你標記給 TA 的照片會當作 TA 的記憶參考。</p>' +
        (shown.length ? '<div style="margin-top:12px">' + grouped(shown, 'ch:' + id + ':' + sec, 'day') + '</div>' : '<div class="empty gl"><b>這裡還沒有照片</b><p>新增照片時選「和誰」為「' + esc(c.name) + '」就會出現在這裡。</p><button class="pill pri" data-a="import" data-char="' + esc(id) + '" data-kind="' + sec + '">新增照片</button></div>');
    },
    sys: function (k) {
      var all = photos(), l, t, sub = '', extra = '', ctx = 'sys:' + k;
      if (k === 'fav') { l = all.filter(function (p) { return p.fav || p.stars; }); t = '我的最愛'; sub = '愛心收藏與星級標記';
        var stf = S.favStar || 0;
        extra = '<div class="chips" style="margin-top:14px">' + [0, 1, 2, 3, 4, 5].map(function (n) { return '<button class="pill' + (stf === n ? ' on' : '') + '" data-a="favStar" data-n="' + n + '">' + (n ? n + ' 星以上' : '全部') + '</button>'; }).join('') + '</div>';
        if (stf) l = l.filter(function (p) { return p.stars >= stf; }); }
      else if (k === 'recentAdd') { l = all.filter(function (p) { return Date.now() - p.added < 30 * DB.DAY; }).sort(function (a, b) { return b.added - a.added; }); t = '最近新增'; sub = '30 天內匯入的照片'; return pageTop(selBtn(l.length)) + head(t, sub, l.length) + (l.length ? '<div style="margin-top:14px">' + grid(l, ctx, 4) + '</div>' : emptyNote('最近沒有加入新照片')); }
      else if (k === 'recentView') { l = all.filter(function (p) { return p.viewed; }).sort(function (a, b) { return b.viewed - a.viewed; }).slice(0, 200); t = '最近瀏覽'; sub = '最近打開過的照片'; return pageTop((l.length ? '<button class="pill" data-a="clearViewed">清除紀錄</button>' : '')) + head(t, sub, l.length) + (l.length ? '<div style="margin-top:14px">' + grid(l, ctx, 4) + '</div>' : emptyNote('還沒有瀏覽紀錄')); }
      else if (k === 'trash') {
        l = S.P.filter(function (p) { return p.del; }).sort(function (a, b) { return b.del - a.del; });
        return pageTop(l.length ? '<button class="pill dng" data-a="emptyTrash">全部清除</button>' : '') + head('最近刪除', '照片保留 30 天，之後自動清除。可提前清除或還原。', l.length) +
          (S.lockedTrash ? '<button class="pill" data-a="unlock">解鎖後查看已刪除的私密照片</button>' : '') +
          (l.length ? '<div class="acts"><button class="pill" data-a="restoreAll">全部還原</button></div><div style="margin-top:8px">' + l.map(function () { return ''; }).join('') + grid(l, ctx, 3).replace(/<\/button>/g, '</button>') + '</div>' +
            '<p class="muted num" style="font-size:12px;text-align:center;margin-top:14px">最早的一張還剩 ' + Math.max(0, Math.ceil((DB.KEEP_DEL - (Date.now() - Math.min.apply(null, l.map(function (p) { return p.del; })))) / DB.DAY)) + ' 天</p>' : (S.lockedTrash ? '' : emptyNote('沒有刪除的照片')));
      }
      else if (k === 'dups') return dupPage();
      else if (k === 'private') return privPage();
      else if (k === 'unsorted') { l = all.filter(function (p) { return !p.kind.length && !p.albums.length && !p.chars.length; }); t = '尚未分類'; sub = '沒有分類、沒有相冊、沒標記角色的照片'; }
      return pageTop(selBtn(l.length)) + head(t, sub, l.length) + extra + (l.length ? '<div style="margin-top:14px">' + grouped(l, ctx, 'day') + '</div>' : emptyNote('這裡還沒有照片'));
    },
    day: function (d) {
      var l = photos().filter(function (p) { return ymd(p.at) === d; }).sort(function (a, b) { return a.at - b.at; });
      var info = (S.PR.days || {})[d] || {};
      var t = new Date(d + 'T12:00:00');
      return pageTop(selBtn(l.length) + '<button class="ib" data-a="playDay" data-d="' + d + '" aria-label="播放">' + ic('play') + '</button>') +
        '<div class="pg-h"><div class="kick num">' + d.replace(/-/g, '.') + ' · 星期' + WK[t.getDay()] + '</div><h1 class="h1">' + esc(info.t || autoTitle(l, t)) + '</h1><div class="sub num">' + l.length + ' 張照片</div></div>' +
        '<button class="note gl" data-a="dayEdit" data-d="' + d + '" style="display:block;width:100%;text-align:left;margin-top:14px;padding:14px 16px;border-radius:20px"><small class="kick" style="font-size:11px;color:var(--gold)">Diary</small>' +
        '<p style="margin:6px 0 0;font-family:var(--hand);font-size:16px;line-height:1.7;' + (info.diary ? '' : 'color:var(--dim);font-family:var(--sans);font-size:13px') + '">' + esc(info.diary || '替這一天寫幾句日記、改個標題…') + '</p></button>' +
        '<div style="margin-top:14px">' + grid(l, 'day:' + d, 3) + '</div>';
    },
    search: function (q, pg) { return searchPage(pg); },
    memset: function () { return memSettings(); }
  };
  function head(t, sub, n) { return '<div class="pg-h"><h1 class="h1">' + esc(t) + '</h1><div class="sub">' + esc(sub) + (n != null ? ' · <span class="num">' + n + '</span> 張' : '') + '</div></div>'; }
  function emptyNote(t) { return '<div class="empty gl"><b style="font-size:15px">' + esc(t) + '</b></div>'; }

  // 相冊主題排版
  function styled(l, st, ctx) {
    CTX[ctx] = l.map(function (p) { return p.id; });
    var cap = function (p, i) {
      if (st === 'film') return 'NO.' + String(i + 1).padStart(3, '0');
      if (st === 'holo') return 'MEM_' + String(i + 1).padStart(4, '0');
      if (st === 'star') { var d = new Date(p.at); return (d.getMonth() + 1) + '.' + d.getDate(); }
      return p.note ? p.note.slice(0, 14) : md(p.at);
    };
    var items = l.map(function (p, i) {
      var r = ((hue(p.id) % 9) - 4) * 0.8;
      var extra = st === 'polaroid' ? '<em>' + "'" + String(new Date(p.at).getFullYear()).slice(2) + ' ' + (new Date(p.at).getMonth() + 1) + ' ' + new Date(p.at).getDate() + '</em>' : st === 'scrap' && i % 3 === 0 ? '<b>' + ['♡', '✿', '☆'][i % 3] + '</b>' : '';
      return '<button type="button" class="ph" data-a="open" data-id="' + p.id + '" data-ctx="' + ctx + '" style="--r:' + r.toFixed(1) + 'deg;--ry:' + (i % 2 ? -6 : 6) + 'deg"><i' + bg(p.id, st === 'gallery' && i % 5 === 0 ? 'f' : '') + '></i>' + extra + '<span>' + esc(cap(p, i)) + '</span></button>';
    }).join('');
    var lines = '';
    if (st === 'star' && l.length > 1) {
      var rows = Math.ceil(l.length / 3), pts = l.map(function (p, i) { return [((i % 3) * 2 + 1) / 6 * 100, (Math.floor(i / 3) + 0.42) / rows * 100]; });
      lines = '<svg class="lines" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><polyline fill="none" stroke="rgba(200,214,255,.4)" stroke-width=".3" stroke-dasharray="1 1" points="' + pts.map(function (q) { return q[0].toFixed(1) + ',' + q[1].toFixed(1); }).join(' ') + '"/></svg>';
    }
    return '<div class="ast st-' + st + '">' + lines + items + '</div>';
  }

  // ============================================================
  // 08｜回憶
  // ============================================================
  function autoTitle(l, d) {
    var p = l.find(function (x) { return x.place; });
    if (p) return p.place;
    var c = l.find(function (x) { return x.chars.length; });
    var m = d.getMonth(), h = l.length ? new Date(l[0].at).getHours() : 12;
    var when = h < 6 ? '深夜' : h < 11 ? '早晨' : h < 14 ? '午間' : h < 18 ? '午後' : '夜晚';
    if (c) return '和' + c.chars[0].name + '的' + when;
    if (l.some(function (x) { return x.kind.indexOf('anniv') >= 0; })) return '紀念的一天';
    if (l.some(function (x) { return x.kind.indexOf('travel') >= 0; })) return '旅途中';
    return season(m) + when;
  }
  function memCards() {
    var all = photos().filter(function (p) { return !p.noMem && !p.video; }), now = new Date(), out = [];
    var today = all.filter(function (p) { return ymd(p.at) === ymd(now); });
    if (today.length) out.push({ k: 'today', t: '今日回憶', s: today.length + ' 張 · ' + md(now), l: today });
    var ly = all.filter(function (p) { var d = new Date(p.at); return d.getMonth() === now.getMonth() && d.getDate() === now.getDate() && d.getFullYear() < now.getFullYear(); });
    if (ly.length) out.push({ k: 'lastyear', t: '去年今日', s: (now.getFullYear() - new Date(ly[0].at).getFullYear()) + ' 年前的今天 · ' + ly.length + ' 張', l: ly });
    var mo = all.filter(function (p) { var d = new Date(p.at); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth(); });
    if (mo.length) out.push({ k: 'month', t: MZH[now.getMonth()] + '月回顧', s: '本月 ' + mo.length + ' 張', l: mo });
    var yr = all.filter(function (p) { return new Date(p.at).getFullYear() === now.getFullYear(); });
    if (yr.length > 3) out.push({ k: 'year', t: now.getFullYear() + ' 年度相冊', s: '今年 ' + yr.length + ' 張 · 精選 ' + Math.min(30, yr.length) + ' 張', l: yr.slice().sort(function (a, b) { return (b.stars + (b.fav ? 2 : 0)) - (a.stars + (a.fav ? 2 : 0)); }).slice(0, 30) });
    var tr = all.filter(function (p) { return p.kind.indexOf('travel') >= 0; });
    if (tr.length) out.push({ k: 'travel', t: '旅行紀錄', s: tr.length + ' 張 · ' + (tr.find(function (p) { return p.place; }) || {}).place || '旅途', l: tr });
    allChars().forEach(function (c) { var l = all.filter(function (p) { return p.chars.some(function (x) { return x.id === c.id; }); }); if (l.length >= 2) out.push({ k: 'char:' + c.id, t: '和' + c.name + '的回憶', s: '角色互動回顧 · ' + l.length + ' 張', l: l }); });
    return out;
  }
  var MEMS = {};
  function tabMem() {
    var auto = S.PR.autoMem !== false, cards = auto ? memCards() : [];
    MEMS = {}; cards.forEach(function (c) { MEMS[c.k] = c; });
    var all = photos(), days = {}, order = [];
    all.forEach(function (p) { var d = ymd(p.at); if (!days[d]) { days[d] = []; order.push(d); } days[d].push(p); });
    var h = '<div class="top"><button class="ib" data-a="home" aria-label="回主畫面">' + ic('back') + '</button><span class="sp"></span><button class="ib" data-a="go" data-go="memset:" aria-label="回憶設定">' + ic('manage') + '</button></div>' +
      '<div style="margin:14px 4px 0"><div class="kick">Memories</div><h1 class="h1">回憶</h1></div>';
    if (auto) h += cards.length ? '<div class="h2"><b>為你整理</b><small>今日回憶、去年今日、本月與年度回顧</small></div><div class="mems">' + cards.map(function (c) {
      return '<button class="mem" data-a="playMem" data-k="' + esc(c.k) + '"><span class="bg"' + bg(c.l[0].id, 'f') + '></span><span class="tx"><span class="kick">' + esc(c.k === 'lastyear' ? 'On this day' : c.k.indexOf('char:') === 0 ? 'Together' : 'Memories') + '</span><b>' + esc(c.t) + '</b><span>' + esc(c.s) + '</span></span></button>';
    }).join('') + '</div>' : '';
    else h += '<div class="card gl" style="margin-top:16px;font-size:13px;color:var(--mut);line-height:1.6">自動回顧已關閉。右上角可以重新打開。</div>';
    h += '<div class="h2"><b>回憶時間軸</b><small class="num">' + order.length + ' 天</small></div>';
    if (!order.length) return h + emptyNote('有照片之後，這裡會一天一天排好');
    h += '<div class="tl">' + order.slice(0, 120).map(function (d) {
      var l = days[d], info = (S.PR.days || {})[d] || {}, t = new Date(d + 'T12:00:00');
      var diary = (info.diary ? 1 : 0) + l.filter(function (p) { return p.diary; }).length, cm = l.reduce(function (n, p) { return n + p.comments.length; }, 0);
      var meta = [l.length + '張照片']; if (diary) meta.push(diary + '篇日記'); if (cm) meta.push(cm + '則留言'); if (l.some(function (p) { return p.kind.indexOf('anniv') >= 0; })) meta.push('紀念日');
      return '<button class="tli" data-a="go" data-go="day:' + d + '"><span class="d num">' + ymdZh(t) + '</span><b>' + esc(info.t || autoTitle(l.slice().sort(function (a, b) { return a.at - b.at; }), t)) + '</b><small>' + meta.join(' · ') + '</small>' +
        '<span class="str">' + l.slice(0, 4).map(function (p) { return '<i' + bg(p.id) + '></i>'; }).join('') + (l.length > 4 ? '<em class="num">+' + (l.length - 4) + '</em>' : '') + '</span></button>';
    }).join('') + '</div>';
    return h;
  }
  function memSettings() {
    var ex = S.P.filter(function (p) { return p.noMem && !p.del; });
    return pageTop() + head('回憶設定', '自動回顧可以關閉，也能排除不想再看到的照片') +
      '<div class="sys gl" style="margin-top:16px"><div class="row"><span class="t"><b>自動回顧</b><small>今日回憶、去年今日、本月回顧、年度相冊、角色互動回顧</small></span><button class="sw" role="switch" aria-checked="' + (S.PR.autoMem !== false) + '" data-a="togAutoMem" aria-label="自動回顧"></button></div>' +
      '<div class="row"><span class="t"><b>主介面精選</b><small>主介面上方的「本月記憶」卡片</small></span><button class="sw" role="switch" aria-checked="' + (S.PR.hero !== false) + '" data-a="togHero" aria-label="主介面精選"></button></div></div>' +
      '<div class="h2"><b>不再出現在回憶的照片</b><small class="num">' + ex.length + ' 張</small></div>' +
      (ex.length ? '<p class="muted" style="font-size:12px;margin:0 4px 10px">點一張可以改回來（檢視器的「⋯」→ 在回憶中出現）。</p>' + grid(ex, 'noMem', 4) : emptyNote('沒有排除的照片'));
  }

  // ---------- 回憶播放 ----------
  function play(list, title, kick) {
    list = list.filter(function (p) { return !p.video; }).slice(0, 24);
    if (!list.length) { toast('沒有可以播放的照片'); return; }
    var el = document.createElement('div'); el.className = 'play-v'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', title);
    el.innerHTML = list.map(function () { return '<div class="fr"></div>'; }).join('') + '<div class="bars">' + list.map(function () { return '<span><i></i></span>'; }).join('') + '</div>' +
      '<div class="cap"><div class="kick">' + esc(kick || 'Memories') + '</div><b>' + esc(title) + '</b><p></p></div><button class="ib x" aria-label="關閉">' + ic('x') + '</button>';
    $('#al-layer').appendChild(el);
    var frs = $$('.fr', el), bars = $$('.bars span', el), i = -1, T = 0, cap = $('.cap p', el);
    list.forEach(function (p, j) { DB.url(p.id, 'f').then(function (u) { frs[j].style.backgroundImage = 'url("' + u + '")'; }); });
    function step(d) {
      clearTimeout(T); i += d || 1;
      if (i >= list.length) { close(); return; }
      if (i < 0) i = 0;
      frs.forEach(function (f, j) { f.classList.toggle('on', j === i); });
      bars.forEach(function (b, j) { b.className = j < i ? 'done' : j === i ? 'run' : ''; });
      cap.textContent = list[i].note || (md(list[i].at) + (list[i].place ? ' · ' + list[i].place : ''));
      T = setTimeout(step, 4500);
    }
    function close() { clearTimeout(T); el.classList.remove('on'); setTimeout(function () { el.remove(); }, 500); }
    el.addEventListener('click', function (e) {
      if (e.target.closest('.x')) { close(); return; }
      step(e.clientX < el.getBoundingClientRect().width / 3 ? -1 : 1);
    });
    requestAnimationFrame(function () { el.classList.add('on'); step(1); });
  }

  // ============================================================
  // 創作／管理
  // ============================================================
  function tabCreate() {
    var all = photos().filter(function (p) { return !p.video; }), p0 = all[0], p1 = all[1] || p0;
    var now = new Date();
    return '<div class="top"><button class="ib" data-a="home" aria-label="回主畫面">' + ic('back') + '</button><span class="sp"></span></div>' +
      '<div style="margin:14px 4px 0"><div class="kick">Studio</div><h1 class="h1">創作</h1></div>' +
      '<div class="h2"><b>電子紀念冊</b><small>3D 封面、拖曳翻頁、手寫留言</small></div>' +
      '<button class="card gl iri" data-a="bookPick" style="display:flex;gap:16px;align-items:center;width:100%;text-align:left">' +
      '<span style="width:86px;height:110px;flex:none;border-radius:4px 10px 10px 4px;background:linear-gradient(135deg,#3A2A22,#1E1511);box-shadow:inset 6px 0 0 rgba(0,0,0,.35), 0 14px 24px -10px #000;display:flex;align-items:center;justify-content:center;font-family:var(--serif);font-style:italic;color:var(--gold);font-size:13px;letter-spacing:.14em">Memory</span>' +
      '<span><b style="display:block;font-family:var(--zh);font-size:17px;letter-spacing:.08em">把相冊變成一本書</b><small style="display:block;margin-top:6px;color:var(--mut);font-size:12.5px;line-height:1.6">雙頁排版、紙張陰影、書籤、翻頁音效，最後一頁有一封可以拆開的信。</small></span></button>' +
      '<div class="h2"><b>相冊主題</b><small>8 套排版與美術風格</small></div><div class="themes">' + STYLES.map(function (s, i) {
        return '<button class="thm gl" data-a="stylePick" data-st="' + s[0] + '"><span class="pv">' + miniStyle(s[0], all) + '<span class="no">' + pad(i + 1) + '</span></span><span class="tx"><b>' + s[1] + '</b><small>' + s[2] + '</small></span></button>';
      }).join('') + '</div>' +
      '<div class="h2"><b>桌面相簿小工具</b><small>放到 WARMTH 主畫面</small></div><div class="wgs">' +
      '<button class="wg" data-a="widget" data-w="polaroid"><span class="box"><span class="wpol"><i' + bg(p0 && p0.id) + '></i><span>Little memories ♡</span></span></span><b>拍立得組件</b><small>2×2</small></button>' +
      '<button class="wg" data-a="widget" data-w="film"><span class="box" style="background:#0D0D0F"><span class="wfilm"><i' + bg(p1 && p1.id) + '></i><span>FILM NO.001<br>' + ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'][now.getMonth()] + '. ' + pad(now.getDate()) + '. ' + now.getFullYear() + '</span></span></span><b>膠片組件</b><small>2×2</small></button>' +
      '<button class="wg wide" data-a="widget" data-w="wall"><span class="box"><span class="wwall">' + [0, 1, 2, 3, 4].map(function (i) { return '<i' + bg(all[i] && all[i].id) + '></i>'; }).join('') + '<span>生活中的小小碎片</span></span></span><b>照片牆組件</b><small>4×2</small></button></div>' +
      '<p class="muted" style="font-size:12px;line-height:1.65;margin:10px 4px 0">輪播相冊、心形拼圖、紀念日倒數、透明相框、懸掛照片、角色立繪展示、每日隨機照片與動態 GIF 相框還在製作中。</p>' +
      '<div class="h2"><b>拼圖</b><small>做好的圖會存回相簿</small></div><div class="chips">' +
      '<button class="pill" data-a="collage" data-m="nine">' + ic('grid') + '九宮格</button><button class="pill" data-a="collage" data-m="long">' + ic('copy') + '長圖</button><button class="pill" data-a="collage" data-m="free">' + ic('sticker') + '自由拼貼</button></div>' +
      '<div class="h2"><b>AI 相簿助手</b></div><button class="row gl" data-a="ai" style="border-radius:20px;--c1:#B58CF5;--c2:#5B3FA8"><span class="ico">' + ic('spark') + '</span><span class="t"><b>用一句話整理相簿</b><small>「把這個月的遊戲截圖整理成一本相冊」</small></span></button>';
  }
  function miniStyle(st, all) {
    var a = all[0] && all[0].id, b = all[1] && all[1].id;
    var M = {
      polaroid: '<span style="position:absolute;inset:0;background:#20283A"></span><span style="position:absolute;left:16%;top:14%;width:40%;background:#FBF8F2;padding:4px 4px 14px;transform:rotate(-6deg);box-shadow:0 6px 12px rgba(0,0,0,.5)"><i style="display:block;aspect-ratio:1;background:#bbb center/cover"' + bg(a) + '></i></span><span style="position:absolute;right:12%;top:22%;width:38%;background:#FBF8F2;padding:4px 4px 14px;transform:rotate(5deg);box-shadow:0 6px 12px rgba(0,0,0,.5)"><i style="display:block;aspect-ratio:1;background:#999 center/cover"' + bg(b) + '></i></span>',
      film: '<span style="position:absolute;inset:0;background:#0A0A0A"></span><span style="position:absolute;left:0;right:0;top:8px;height:6px;background:repeating-linear-gradient(90deg,#DCD6C8 0 6px,transparent 6px 13px)"></span><span style="position:absolute;left:0;right:0;bottom:8px;height:6px;background:repeating-linear-gradient(90deg,#DCD6C8 0 6px,transparent 6px 13px)"></span><span style="position:absolute;left:6%;right:52%;top:22px;bottom:22px;background:#444 center/cover;filter:sepia(.2)"' + bg(a) + '></span><span style="position:absolute;left:52%;right:6%;top:22px;bottom:22px;background:#555 center/cover;filter:sepia(.2)"' + bg(b) + '></span>',
      scrap: '<span style="position:absolute;inset:0;background:#FFF4F6;background-image:radial-gradient(circle at 8px 8px, rgba(242,167,184,.4) 2px, transparent 2.5px);background-size:16px 16px"></span><span style="position:absolute;left:22%;top:18%;width:52%;background:#fff;padding:4px;transform:rotate(3deg);box-shadow:0 4px 10px rgba(160,80,110,.4)"><i style="display:block;aspect-ratio:4/3;background:#ddd center/cover"' + bg(a) + '></i></span><span style="position:absolute;left:38%;top:12%;width:28%;height:10px;background:repeating-linear-gradient(45deg,#FFC8D7 0 5px,#FFE6EE 5px 10px);transform:rotate(-6deg)"></span><span style="position:absolute;right:12%;bottom:12%;color:#F27A9B;font-size:18px">♡</span>',
      gallery: '<span style="position:absolute;inset:0;background:#F4F2EE"></span><span style="position:absolute;left:10%;top:14%;width:48%;bottom:24%;background:#ccc center/cover"' + bg(a) + '></span><span style="position:absolute;right:10%;top:14%;width:24%;height:34%;background:#bbb center/cover"' + bg(b) + '></span><span style="position:absolute;left:10%;bottom:9%;font:italic 10px var(--serif);letter-spacing:.2em;color:#555">NO.01 — WINTER</span>',
      vintage: '<span style="position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 40%, #F1E3C4, #CDB289)"></span><span style="position:absolute;left:24%;top:14%;width:52%;bottom:14%;background:#FBF3E0;padding:6px;box-shadow:0 4px 10px rgba(80,50,20,.5)"><i style="display:block;height:100%;background:#bba center/cover;filter:sepia(.5)"' + bg(a) + '></i></span><span style="position:absolute;left:8%;bottom:8%;font-size:20px;color:#8A5A3A;transform:rotate(-20deg)">❀</span>',
      holo: '<span style="position:absolute;inset:0;background:radial-gradient(80% 80% at 50% 50%, #12304A, #050A18)"></span><span style="position:absolute;left:18%;right:18%;top:14%;bottom:14%;border-radius:12px;padding:4px;background:linear-gradient(135deg,rgba(120,240,255,.2),rgba(200,120,255,.18));box-shadow:inset 0 0 0 1px rgba(160,230,255,.6),0 0 18px rgba(110,220,255,.5)"><i style="display:block;height:100%;border-radius:9px;background:#123 center/cover"' + bg(a) + '></i></span>',
      rose: '<span style="position:absolute;inset:0;background:radial-gradient(90% 70% at 50% 0%, #3A0E18, #120509 75%)"></span><span style="position:absolute;left:30%;right:30%;top:12%;bottom:18%;padding:3px;border-radius:50% 50% 6px 6px/30% 30% 6px 6px;background:linear-gradient(180deg,#D9D9E0,#7C7C88)"><i style="display:block;height:100%;border-radius:inherit;background:#300 center/cover"' + bg(a) + '></i></span><span style="position:absolute;left:46%;bottom:4%;color:#B3263E;font-size:16px">❦</span>',
      star: '<span style="position:absolute;inset:0;background:radial-gradient(100% 70% at 50% 0%, #1B2350, #070A1A 75%);background-image:radial-gradient(1px 1px at 20% 30%,#fff 50%,transparent 51%),radial-gradient(1px 1px at 80% 20%,#fff 50%,transparent 51%),radial-gradient(1px 1px at 60% 80%,#fff 50%,transparent 51%),radial-gradient(100% 70% at 50% 0%, #1B2350, #070A1A 75%)"></span><svg viewBox="0 0 100 60" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%"><polyline points="22,34 50,22 78,38" fill="none" stroke="rgba(200,214,255,.5)" stroke-width=".5" stroke-dasharray="1.5 1.5"/></svg><i style="position:absolute;left:12%;top:38%;width:20%;aspect-ratio:1;border-radius:50%;background:#123 center/cover;box-shadow:0 0 0 1.5px #cde,0 0 10px rgba(174,200,245,.7)"' + bg(a) + '></i><i style="position:absolute;left:41%;top:20%;width:18%;aspect-ratio:1;border-radius:50%;background:#234 center/cover;box-shadow:0 0 0 1.5px #cde,0 0 10px rgba(174,200,245,.7)"' + bg(b) + '></i><span style="position:absolute;right:12%;top:14%;width:14px;height:14px;border-radius:50%;box-shadow:inset -4px 0 0 #E8EDF6"></span>'
    };
    return M[st] || '';
  }

  function tabManage() {
    var all = S.P.filter(function (p) { return !p.del; }), del = S.P.filter(function (p) { return p.del; });
    var h = '<div class="top"><button class="ib" data-a="home" aria-label="回主畫面">' + ic('back') + '</button><span class="sp"></span></div>' +
      '<div style="margin:14px 4px 0"><div class="kick">Manage</div><h1 class="h1">管理</h1></div>' +
      '<div class="card gl iri" style="margin-top:18px"><div style="display:flex;justify-content:space-between;align-items:baseline"><b style="font-size:15px">這台裝置</b><span class="num muted" id="al-use">計算中…</span></div>' +
      '<div class="meter"><i id="al-meter" style="width:0"></i></div><p class="muted" style="font-size:12px;line-height:1.6;margin:10px 0 0">' + all.length + ' 張照片、' + S.A.filter(function (a) { return a.kind !== 'char'; }).length + ' 本相冊。保留原始解析度與檔案格式（編輯過的照片另存一份，原圖不動）。</p></div>' +
      '<div class="h2"><b>匯入</b></div><div class="sys gl">' +
      mrow('import', '從裝置加入', 'JPG、PNG、WEBP、HEIC、GIF、AVIF、MP4、MOV', 'import', '#6FB4FF', '#3B5BB8') +
      mrow('impCam', '相機膠卷', '把餘溫相機拍的照片收進來', 'cam', '#8FD6C3', '#2F7A6A') +
      (AU ? '<div class="row" style="--c1:#8FA8F0;--c2:#3F4F95"><span class="ico">' + ic('spark') + '</span><span class="t"><b>自動收</b><small data-auto-sub>' + esc(autoSub()) + '</small></span><button class="sw" role="switch" data-auto-sw aria-checked="' + !!(S.AU && S.AU.on) + '" data-a="autoTog" aria-label="自動收進相簿"></button></div>' : '') +
      mrow('impChat', '補收以前的圖', '聊天圖片、AI 畫的圖，不限最近 100 則', 'chat', '#62B6F0', '#2D5F95') +
      mrow('impClock', '時鐘懷錶照片', '懷錶裡放的五張照片', 'clock', '#CDB58A', '#7A6030') + '</div>' +
      '<div class="h2"><b>整理</b></div><div class="sys gl">' +
      mrow('batch', '批次管理', '多選、移動、複製、刪除、匯出', 'sel', '#AEC8F5', '#4A5F8E') +
      mrow('go', '重複照片', '偵測相同或相似圖片', 'dup', '#B58CF5', '#5B3FA8', 'sys:dups') +
      mrow('go', '尚未分類', 'AI 助手可以一次整理', 'folder', '#E7C76A', '#8A6A1A', 'sys:unsorted') +
      mrow('go', '最近刪除', del.length + ' 張 · 保留 30 天', 'trash', '#FF9AAE', '#8A3A4A', 'sys:trash') +
      mrow('go', '私密相冊', '密碼解鎖', 'lock', '#8A93AA', '#3A4256', 'sys:private') + '</div>' +
      '<div class="h2"><b>備份與同步</b></div><div class="sys gl">' +
      mrow('exportAll', '匯出全部照片', '打包成一個 zip（原圖＋編輯後的版本＋資料）', 'down', '#6FB4FF', '#2D4F95') + '</div>' +
      '<div class="card gl iri cloud" id="al-cloud" style="margin-top:12px">' + cloudCard() + '</div>' +
      '<div class="h2"><b>相簿商店</b><small>雲端空間 · 30 天一期</small></div><div class="card gl">' +
      '<p class="muted" style="margin:0;font-size:12.5px;line-height:1.65">每個帳號的雲端有 700 MB 免費空間（和雲端存檔共用）。照片多的話可以加購，用虹幣付（1 元＝500 虹幣）。到期後照片不會被刪，只是不能再上傳新的。</p><div class="plans">' +
      SPACE.map(function (p) { return '<button class="plan" data-a="buySpace" data-sku="' + p[0] + '"><b>' + p[1] + '</b><small>' + p[2] + '</small><em>¥' + p[3] + ' / 30 天</em><small class="num">' + (p[3] * 500).toLocaleString('en-US') + ' 虹幣</small></button>'; }).join('') + '</div>' +
      '<p class="muted num" id="al-space" style="margin:12px 0 0;font-size:12px;line-height:1.6"></p>' +
      '<p class="muted" style="margin:8px 0 0;font-size:12px;line-height:1.6">八套相冊主題、電子書和桌面組件都免費。</p></div>' +
      '<div class="h2"><b>與餘溫其他系統連動</b></div><div class="sys gl">' +
      '<div class="row"><span class="t"><b>聊天視窗</b><small>照片「分享 → 傳給 TA」直接傳進聊天；聊天圖片可以收進相簿</small></span></div>' +
      '<div class="row"><span class="t"><b>ANGEL.NET 動態</b><small>照片「分享 → 發動態」交給朋友圈的發文框</small></span></div>' +
      '<div class="row"><span class="t"><b>桌面小工具</b><small>拍立得、膠片、照片牆組件直接放到主畫面；照片也能設成主畫面桌布</small></span></div></div>';
    setTimeout(function () {
      DB.usage().then(function (n) {
        var el = $('#al-use'); if (!el) return;
        var est = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate() : Promise.resolve(null);
        est.then(function (e) {
          var q = e && e.quota ? e.quota : 0;
          el.textContent = size(n) + (q ? ' / 可用 ' + size(q) : '');
          var m = $('#al-meter'); if (m) m.style.width = Math.max(2, Math.min(100, q ? n / q * 100 : 4)) + '%';
        });
      });
      spacePaint();
    }, 30);
    return h;
  }
  var SPACE = [['space-20', '20 GB', '個人回憶', 6], ['space-100', '100 GB', '角色收藏家', 18], ['space-500', '500 GB', '收藏館', 45]];
  var CL = window.WarmthAlbumCloud;
  async function syncAlbum(bind=false) {
    if(!CL)return;
    try{
      const prefs=await DB.prefs();
      if(!prefs.cloudOwner||!prefs.cloudSession)bind=true;
      if(bind&&!await confirmBox('開啟相簿版本保護？',
        '這個帳號會備份一般照片、備註和日記到私人雲端。相簿開啟時會自動同步。保留最近六版，舊網頁要更新才能同步。沒有端對端加密。',
        '開啟備份'))return;
      let result;
      try{result=bind?await CL.enable():await CL.sync();}
      catch(e){
        if(e.code!=='REVIEW'||!e.review)throw e;
        if(!await confirmBox('請確認合併方式',e.message,e.action||'確認並同步'))return;
        result=await CL.sync({review:e.review});
      }
      const {up,down,rev,del}=result;
      const counts=[up&&'備份 '+up+' 張',down&&'取回 '+down+' 張',del&&'移至最近刪除 '+del+' 張'].filter(Boolean);
      toast('已同步至第 '+rev+' 版'+(counts.length?' · '+counts.join('，'):''));
      spacePaint();
    }catch(e){saveError(e);}
    finally{S.PR=await DB.prefs();cloudPaint();}
  }
  function backupSheet(){
    let closed=false,request=0;
    const view=sheet('<h3>相簿版本</h3><p class="lead" role="status">正在核對雲端備份…</p>'+
      '<div class="al-backups"></div><div class="btns"><button class="pill" data-history="close">關閉</button>'+
      '<button class="pill pri" data-history="save" hidden disabled>另存副本</button></div>',
      {focus:false,onClose:()=>{closed=true;off();removeEventListener('pagehide',view.close);}});
    const off=DB.on(event=>{
      if(['lock','external-lock','external-pin','prefs','external'].includes(event))view.close();
    });
    addEventListener('pagehide',view.close,{once:true});
    const list=$('.al-backups',view.el),status=$('[role=status]',view.el),save=$('[data-history=save]',view.el);
    const selected=new Set();
    const back='<button class="pill" data-history="back">回到版本清單</button>';
    let token='',rows=[],from=0;
    function showPhotos(){
      const batch=rows.slice(from,from+24);
      list.innerHTML=back+batch.map((p,i)=>'<label class="row gl"><input type="checkbox" data-choice="'+(from+i)+'" '+
        (selected.has(p.id)?'checked':'')+'><span><b>'+esc(p.name)+'</b><small>'+
        (p.private?'私密 · ':'')+(p.deleted?'最近刪除 · ':'')+esc(p.at?ymd(p.at):'日期未知')+
        (p.bytes?' · '+esc(size(p.bytes)):'')+'</small></span></label>').join('')+
        (rows.length>24?'<div class="btns"><button class="pill" data-history="prev" '+(from?'':'disabled')+
        '>上一頁</button><button class="pill" data-history="next" '+(from+24<rows.length?'':'disabled')+'>下一頁</button></div>':'');
      status.textContent=rows.length?'選擇要還原的照片。原本的照片會保留，每次上限 50 張。':'沒有可還原的照片。檢視私密備份前，請先開啟私密備份並解鎖。';
      save.hidden=false;
      save.disabled=!selected.size;
      save.textContent='另存副本（'+selected.size+'）';
    }
    async function load(next=''){
      const n=++request;
      token=next;rows=[];from=0;selected.clear();
      list.replaceChildren();save.hidden=true;
      status.textContent='正在讀取版本…';
      try{
        const result=await (token?CL.listVersion(token):CL.history());
        if(closed||n!==request)return;
        if(token){rows=result;showPhotos();return;}
        status.textContent=result.length?'最近六版。還原為本機副本，之後會依目前設定同步。':'目前沒有版本，請先同步一次。';
        list.innerHTML=result.map(v=>'<button class="row gl" data-version="'+esc(v.token)+'"><span><b>'+
          (v.rev?'第 '+v.rev+' 版':'啟用前的備份')+'</b><small>'+esc(ymd(+new Date(v.at))+' '+hm(+new Date(v.at)))+
          ' · 清單 '+esc(size(v.bytes))+'</small></span>'+ic('down')+'</button>').join('');
      }catch(e){
        if(closed||n!==request)return;
        status.textContent=e.message||'版本讀取失敗';
        list.innerHTML='<button class="pill" data-history="back">重新讀取版本</button>';
      }
    }
    view.el.addEventListener('change',e=>{
      const box=e.target.closest('[data-choice]');
      if(!box)return;
      const row=rows[+box.dataset.choice];
      if(!row)return;
      if(box.checked&&selected.size>=50){box.checked=false;toast('一次最多還原 50 張');return;}
      if(box.checked)selected.add(row.id);else selected.delete(row.id);
      save.disabled=selected.size===0;
      save.textContent='另存副本（'+selected.size+'）';
    });
    view.el.addEventListener('click',async e=>{
      const b=e.target.closest('button');
      if(!b||closed)return;
      if(b.dataset.version)return load(b.dataset.version);
      const op=b.dataset.history;
      if(op==='close')return view.close();
      if(op==='back')return load();
      if(op==='prev'||op==='next'){
        from=op==='next'?from+24:Math.max(0,from-24);
        showPhotos();view.el.scrollTop=0;return;
      }
      if(op!=='save'||!token||!selected.size)return;
      const ids=[...selected];
      const ok=await confirmBox('另存 '+ids.length+' 張照片？','會新增獨立副本，原本的照片與雲端版本都會保留。','另存副本');
      if(!ok||closed)return;
      view.close();
      try{toast('已另存 '+await CL.restore(token,ids)+' 張照片');}catch(e){saveError(e);}
    });
    load();
  }
  function cloudCard() {
    var st = CL ? CL.status() : { state: 'na' }, on = !!S.PR.cloud;
    var line = !CL ? '這個版本沒有雲端功能' : !on ? '關閉中：照片只在這台裝置' : st.state === 'sync' ? (st.msg || '同步中…') : st.code === 'REVIEW' ? '待確認，請按「現在同步」' : st.code === 'CANCEL' ? '已停止同步' : st.state === 'err' ? '同步未完成 · ' + (st.msg || '') : st.at ? '已同步 · ' + md(st.at) + ' ' + hm(st.at) : '已開啟';
    var meter = st.max ? '<div class="meter"><i style="width:' + Math.max(2, Math.min(100, st.used / st.max * 100)) + '%"></i></div><p class="muted num" style="font-size:12px;margin:8px 0 0">帳號雲端用量 ' + size(st.used) + ' / ' + size(st.max) + '（含聊天的雲端存檔）</p>' : '';
    return '<div style="display:flex;align-items:center;gap:12px"><span class="ico" style="--c1:#7FA8E0;--c2:#34507F">' + ic('cloud') + '</span><span style="flex:1;min-width:0"><b style="font-size:15px">雲端相簿</b><small class="muted" style="display:block;font-size:12px;margin-top:2px">' + esc(line) + '</small></span>' +
      '<button class="sw' + (on ? ' on' : '') + '" data-a="cloudToggle" role="switch" aria-checked="' + on + '" aria-label="雲端相簿"><i></i></button></div>' +
      (st.state === 'sync' ? '<div class="meter"><i style="width:' + (st.p || 3) + '%"></i></div>' : meter) +
      '<p class="muted" style="font-size:12px;line-height:1.65;margin:10px 0 0">登入同一個 WARMTH 帳號的裝置會拿到同一本相簿：照片、編輯過的版本、相冊、收藏、留言、日記都會同步。使用帳號權限保護，沒有端對端加密。保留最近六版。</p>' +
      (st.state==='sync'?'<div class="acts"><button class="pill" data-a="cloudStop">停止同步</button></div>':on?
        '<div class="acts"><button class="pill" data-a="cloudSync">'+ic('cloud')+'現在同步</button>'+
        (S.PR.cloudOwner?'<button class="pill" data-a="cloudHistory">版本與還原</button>'+
          '<button class="pill'+(S.PR.cloudPriv?' on':'')+'" data-a="cloudPriv">'+ic('lock')+
          (S.PR.cloudPriv?'私密照片也備份':'私密照片不備份')+'</button>':'')+'</div>':'');
  }
  function cloudPaint() { var el = $('#al-cloud'); if (el) el.innerHTML = cloudCard(); }
  // The album is a cached frame. Stop old reads and confirmations as soon
  // as either the WOS profile or its signed-in account changes.
  const albumOwner = W?.draftOwner?.();
  let albumRetired = false, confirmingSpace = false, spaceDialog = null, spaceRevision = 0;
  function albumCurrent() {
    return !albumRetired && W?.isCurrentProfile?.() !== false && W?.draftOwner?.() === albumOwner;
  }
  W?.onOwnerChange?.(() => {
    albumRetired = true;
    if(V)closeViewer();
    clearSlides($('#al-layer'));
    detachGrids();
    clearEffects();
    ++spaceRevision;
    spaceDialog?.close(false);
    const el = $('#al-space');
    if (el) el.textContent = '';
  });
  function spacePaint() {
    const el = $('#al-space'), cloudOwner = S.PR.cloudOwner, revision = ++spaceRevision;
    if (!el || !CL || !S.PR.cloud || !albumCurrent()) return;
    CL.quota().then(function (q) {
      if (revision !== spaceRevision || !el.isConnected || !albumCurrent() ||
          !S.PR.cloud || S.PR.cloudOwner !== cloudOwner) return;
      el.textContent = q.extra ? '已加購 ' + size(q.extra) + (q.until ? '，到 ' + ymdZh(Date.parse(q.until)) : '') : '';
      cloudPaint();
    }, function () { /* 沒登入或還沒開通 */ });
  }
  async function buySpace(sku) {
    if (confirmingSpace || !albumCurrent() || privacyGate) return;
    const pl = SPACE.find(x => x[0] === sku);
    if (!pl) return;
    const official = () => { try { return window.top.YWOfficial; } catch { return null; } };
    const OF = official(), owner = OF?.accountId;
    if (!OF?.spend) { toast('從 WARMTH 主畫面打開相簿才能購買'); return; }
    if (!OF.signedIn || !owner) { toast('請登入後重新核對。'); return; }
    const current = () => albumCurrent() && OF === official() && OF.signedIn && OF.accountId === owner;
    const cost = pl[3] * 500;
    confirmingSpace = true;
    try {
      const yes = await confirmBox('加購 ' + pl[1] + ' 雲端空間？', '30 天，' + cost.toLocaleString('en-US') +
        ' 虹幣（¥' + pl[3] + '）。同容量還沒到期的話，接在到期日後面。', '用虹幣購買', false, dialog => { spaceDialog = dialog; });
      spaceDialog = null;
      if (!yes || privacyGate || !albumVisible) return;
      if (!current()) { if (albumCurrent()) toast('帳號已變更，請重新核對。'); return; }
      toast('處理中…');
      const r = await OF.spend('space', sku, cost);
      if (!current()) return;
      toast(r.dup ? '已核對原訂單，沒有重複扣款。' : '已更新雲端空間，明細可在錢包查看。');
      spacePaint();
    } catch (error) {
      if (current()) toast(error?.message || '結果未確認，請核對明細。');
    } finally {
      spaceDialog = null;
      confirmingSpace = false;
    }
  }
  function mrow(a, t, s, i, c1, c2, go) { return '<button class="row" data-a="' + a + '"' + (go ? ' data-go="' + go + '"' : '') + ' style="--c1:' + c1 + ';--c2:' + c2 + '"><span class="ico">' + ic(i) + '</span><span class="t"><b>' + t + '</b><small>' + s + '</small></span>' + ic('back', 'chev').replace('d="M15 6l-6 6 6 6"', 'd="M9 6l6 6-6 6"') + '</button>'; }

  // ---------- 重複照片 ----------
  function dupGroups() {
    var l = S.P.filter(function (p) { return !p.del && p.hash; }), used = {}, out = [];
    l.forEach(function (p, i) {
      if (used[p.id]) return;
      var g = [p];
      for (var j = i + 1; j < l.length; j++) { var q = l[j]; if (!used[q.id] && DB.ham(p.hash, q.hash) <= 6) { g.push(q); used[q.id] = 1; } }
      if (g.length > 1) { used[p.id] = 1; out.push(g); }
    });
    return out;
  }
  function dupPage() {
    var gs = dupGroups();
    return pageTop() + head('重複照片', '相同或相似的圖片放在一起；每組保留第一張、其他移到最近刪除') +
      (gs.length ? '<div class="acts"><button class="pill pri" data-a="dupClean">每組只留一張（' + gs.reduce(function (n, g) { return n + g.length - 1; }, 0) + ' 張移到最近刪除）</button></div>' + gs.map(function (g, i) {
        return '<div class="grp"><b>第 ' + (i + 1) + ' 組</b><small class="num">' + g.length + ' 張 · ' + (DB.ham(g[0].hash, g[1].hash) === 0 ? '相同' : '相似') + '</small></div>' + grid(g, 'dup' + i, 4);
      }).join('') : emptyNote('沒有找到重複的照片'));
  }

  // ---------- 私密相冊 ----------
  function privPage() {
    if (!DB.isUnlocked()) {
      return pageTop() + head('私密相冊', '需要密碼或 Face ID／指紋才能看') + '<div class="empty gl"><b>' + ic('lock').replace('class="ic"', 'class="ic" style="width:34px;height:34px;margin:0 auto 10px;stroke:var(--ice)"') + '已上鎖</b><p>輸入密碼後才會顯示。私密照片不會出現在其他相冊、回憶與搜尋裡。</p><button class="pill pri" data-a="unlock">解鎖</button></div>';
    }
    var l = S.P.filter(function (p) { return p.priv && !p.del; }).sort(function (a, b) { return b.at - a.at; });
    setTimeout(bioRow, 30);
    return pageTop(selBtn(l.length) + '<button class="pill" data-a="relock">' + ic('lock') + '上鎖</button>') + head('私密相冊', '只有輸入密碼後才看得到', l.length) +
      '<div class="acts"><button class="pill" data-a="import" data-priv="1">' + ic('plus') + '加入私密照片</button><button class="pill" data-a="changePin">更改密碼</button><button class="pill" data-a="bioToggle" id="al-bio" hidden>' + ic('face') + '<span>生物辨識</span></button></div>' +
      (l.length ? grid(l, 'priv', 3) : emptyNote('把照片移進來：在照片的「⋯」選「移到私密相冊」'));
  }
  function bioRow() {
    var b = $('#al-bio'); if (!b) return;
    Promise.all([DB.bioAvailable(), DB.bioOn()]).then(function (r) {
      if (!r[0] && !r[1]) return;
      b.hidden = false; b.classList.toggle('on', r[1]); $('span', b).textContent = r[1] ? '生物辨識：開' : '開啟 Face ID／指紋';
    });
  }
  function bioAsk() {
    return DB.bioAvailable().then(function (ok) {
      if (!ok || !albumVisible || !DB.isUnlocked()) return;
      return confirmBox('也用 Face ID／指紋解鎖？', '開啟後，打開私密相冊時可以用這台裝置的生物辨識，不用每次輸入密碼。密碼仍然有效。', '開啟').then(function (y) {
        if (y) return DB.bioEnroll().then(function () { toast('已開啟生物辨識'); bioRow(); }, function (e) { toast(e && e.name === 'NotAllowedError' ? '沒有完成設定' : (e && e.message) || '這台裝置不能用'); });
      });
    });
  }
  function pinReady(s) { return albumVisible && activePin === s && s.el.isConnected; }
  function showUnlocked(s) {
    if (!pinReady(s) || !DB.isUnlocked()) return;
    s.close();
    removeGate();
    toast('已解鎖');
    refresh();
  }
  function bioTry(s) {
    if (!pinReady(s)) return;
    return DB.bioUnlock().then(function (ok) {
      if (!pinReady(s)) return false;
      if (ok) showUnlocked(s);
      else toast('沒有通過驗證，請輸入密碼');
      return ok;
    }, function (e) { if (pinReady(s) && !(e && e.name === 'NotAllowedError')) toast((e && e.message) || '生物辨識沒有成功，請輸入密碼'); return false; });
  }
  function pinPad(mode, afterSet) {
    if (!albumVisible || activePin || !albumCurrent()) return;
    const attempt=++pinEpoch, page=stack.at(-1), gate=privacyGate;
    const current=()=>albumVisible && !activePin && attempt===pinEpoch &&
      stack.at(-1)===page && privacyGate===gate && albumCurrent();
    Promise.all([DB.hasLock(), DB.bioOn()]).then(function (rs) {
      if (!current()) return;
      var has = rs[0], bio = rs[1] && (mode || 'unlock') === 'unlock' && has;
      mode = mode || (has ? 'unlock' : 'set');
      var code = '', first = '', checking = false;
      var s = sheet('<h3>' + (mode === 'set' ? '設定私密相冊密碼' : mode === 'confirm' ? '再輸入一次' : '輸入密碼') + '</h3><p class="lead" role="status" aria-live="polite" aria-atomic="true">' + (mode === 'set' ? '6 位數字。忘記密碼就看不到私密照片（只存在這台裝置）。' : '解鎖後，離開相簿就會自動上鎖。') + '</p>' +
        '<div class="pin" aria-live="polite">' + [0, 1, 2, 3, 4, 5].map(function () { return '<i></i>'; }).join('') + '</div><div class="keys">' +
        [1, 2, 3, 4, 5, 6, 7, 8, 9].map(function (n) { return '<button data-k="' + n + '">' + n + '</button>'; }).join('') + '<button class="t" data-k="x">取消</button><button data-k="0">0</button><button class="t" data-k="b">刪除</button></div>' +
        (bio ? '<button class="pill wide" data-k="bio" style="margin-top:14px">' + ic('face') + '用 Face ID／指紋解鎖</button>' : ''), {
          mount: privacyGate,
          onClose: function () {
            if (activePin !== s) return;
            activePin = null;
            ++pinEpoch;
            DB.cancelUnlock?.();
            code = first = '';
            s.el.inert = true;
            if (privacyGate) $('button', privacyGate)?.focus({preventScroll:true});
          }
        });
      activePin = s;
      function failed() {
        if (!pinReady(s)) return;
        checking = false;
        $('.lead', s.el).textContent = '無法完成驗證，請檢查裝置的儲存權限後重試。';
      }
      // iPhone 的 Safari 要使用者親手按才肯叫出 Face ID：其他裝置先自動試一次
      if (bio && !/iPhone|iPad|Macintosh/.test(navigator.userAgent)) setTimeout(function () { bioTry(s); }, 260);
      var dots = $$('.pin i', s.el);
      var hint = $('.lead', s.el), normalHint = hint.textContent;
      s.el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-k]'); if (!b) return;
        var k = b.getAttribute('data-k');
        if (!pinReady(s)) return;
        if (k === 'x') { s.close(); return; }
        if (checking) return;
        if (k !== 'b' && hint.textContent !== normalHint) hint.textContent = normalHint;
        if (k === 'bio') { bioTry(s); return; }
        if (k === 'b') code = code.slice(0, -1); else if (code.length < 6) code += k;
        dots.forEach(function (d, i) { d.classList.toggle('on', i < code.length); });
        vib(4);
        if (code.length < 6) return;
        var c = code; code = ''; checking = true;
        setTimeout(function () {
          if (!pinReady(s)) return;
          checking = false;
          dots.forEach(function (d) { d.classList.remove('on'); });
          if (mode === 'set') { first = c; mode = 'confirm'; $('h3', s.el).textContent = '再輸入一次'; return; }
          if (mode === 'confirm') {
            if (c !== first) { $('.pin', s.el).classList.add('err'); setTimeout(function () { $('.pin', s.el).classList.remove('err'); }, 420); mode = 'set'; $('h3', s.el).textContent = '兩次不一樣，重新設定'; return; }
            checking = true;
            DB.setLock(c).then(function (record) {
              if (!pinReady(s) || !record) return;
              s.close(); removeGate(); toast('私密相冊已設定密碼'); refresh(); if(afterSet)afterSet(); setTimeout(bioAsk, 500);
            }, failed);
            return;
          }
          checking = true;
          DB.unlock(c).then(function (ok) {
            if (!pinReady(s)) return;
            checking = false;
            if (ok) showUnlocked(s);
            else {
              var pn = $('.pin', s.el);
              // The brief shake is not perceivable with reduced motion.
              // Keep a readable result until the next attempt.
              hint.textContent = '密碼不正確，請再試一次。';
              pn.classList.add('err');
              vib([30, 40, 30]);
              setTimeout(function () { pn.classList.remove('err'); }, 420);
            }
          }, failed);
        }, 160);
      });
    }, function () {
      if (!current()) return;
      var text = '無法讀取密碼設定，請確認裝置允許儲存後重試。';
      if (privacyGate) $('p', privacyGate).textContent = text;
      else toast(text);
    });
  }

  // ---------- 智慧搜尋 ----------
  function searchPage(pg) {
    var q = pg.opts.q || '';
    var h = pageTop() + '<div class="pg-h"><h1 class="h1">搜尋</h1></div>' +
      '<label class="fld"><span class="sr">搜尋</span><input class="inp" id="al-q" type="search" placeholder="日期、人物、地點、文字、標籤…" value="' + esc(q) + '" enterkeyhint="search" autocomplete="off"></label>' +
      '<div class="chips" style="margin-top:10px">' + ['今天', '這個月', '去年', '收藏', 'AI', '影片'].concat(allChars().slice(0, 6).map(function (c) { return c.name; })).concat(tagCloud().slice(0, 8)).map(function (t) { return '<button class="pill" data-a="qchip" data-q="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>';
    if (!q) return h + '<p class="muted" style="font-size:12.5px;margin:18px 4px;line-height:1.7">可以打「12月」「2026-12-10」「去年」「宋知遠」「咖啡廳」「#冬天」「AI」，多個詞用空格分開（全部符合才會出現）。</p>';
    var l = search(q);
    return h + '<div class="grp"><b>結果</b><small class="num">' + l.length + ' 張</small></div>' + (l.length ? grid(l, 'q', 4) : emptyNote('找不到符合的照片'));
  }
  function tagCloud() { var c = {}; photos().forEach(function (p) { p.tags.forEach(function (t) { c[t] = (c[t] || 0) + 1; }); }); return Object.keys(c).sort(function (a, b) { return c[b] - c[a]; }).map(function (t) { return '#' + t; }); }
  function rangeOf(w, now) {
    now = now || new Date();
    var y = now.getFullYear(), m = now.getMonth(), d0 = new Date(y, m, now.getDate()).getTime();
    if (/今天|今日/.test(w)) return [d0, d0 + DB.DAY];
    if (/昨天/.test(w)) return [d0 - DB.DAY, d0];
    if (/這週|本週|這星期/.test(w)) { var wd = (now.getDay() + 6) % 7; return [d0 - wd * DB.DAY, d0 + DB.DAY]; }
    if (/上個月|上月/.test(w)) return [new Date(y, m - 1, 1).getTime(), new Date(y, m, 1).getTime()];
    if (/這個月|本月|這月/.test(w)) return [new Date(y, m, 1).getTime(), new Date(y, m + 1, 1).getTime()];
    if (/去年/.test(w)) return [new Date(y - 1, 0, 1).getTime(), new Date(y, 0, 1).getTime()];
    if (/今年/.test(w)) return [new Date(y, 0, 1).getTime(), new Date(y + 1, 0, 1).getTime()];
    var a = /(\d{4})[-/.年](\d{1,2})[-/.月](\d{1,2})/.exec(w); if (a) { var t = new Date(+a[1], +a[2] - 1, +a[3]).getTime(); return [t, t + DB.DAY]; }
    var b = /(\d{4})[-/.年](\d{1,2})月?/.exec(w); if (b) return [new Date(+b[1], +b[2] - 1, 1).getTime(), new Date(+b[1], +b[2], 1).getTime()];
    var c = /^(\d{1,2})月(\d{1,2})[日號]?$/.exec(w); if (c) { var t2 = new Date(y, +c[1] - 1, +c[2]).getTime(); return [t2, t2 + DB.DAY]; }
    var e = /^(\d{1,2})月$/.exec(w); if (e) return [new Date(y, +e[1] - 1, 1).getTime(), new Date(y, +e[1], 1).getTime()];
    var f = /^(\d{4})年?$/.exec(w); if (f) return [new Date(+f[1], 0, 1).getTime(), new Date(+f[1] + 1, 0, 1).getTime()];
    return null;
  }
  function match(p, w) {
    var lw = w.toLowerCase().replace(/^#/, '');
    var r = rangeOf(w); if (r) return p.at >= r[0] && p.at < r[1];
    if (/^(收藏|最愛|喜歡)$/.test(w)) return p.fav || p.stars > 0;
    if (/^ai$/i.test(w) || w === 'AI生成') return p.ai;
    if (w === '影片') return !!p.video;
    if (w === '截圖') return /screenshot|截圖|screen/i.test(p.name) || p.kind.indexOf('game') >= 0;
    var kd = Object.keys(KN).filter(function (k) { return KN[k].indexOf(w) >= 0 || w.indexOf(KN[k]) >= 0; });
    if (kd.some(function (k) { return inKind(p, k); })) return true;
    var hay = [p.note, p.place, p.name, p.diary, p.tags.join(' '), p.chars.map(function (c) { return c.name; }).join(' '), p.comments.map(function (c) { return c.text; }).join(' '), ymdZh(p.at), ymd(p.at)].join(' ').toLowerCase();
    return hay.indexOf(lw) >= 0;
  }
  function search(q) { var ws = String(q).trim().split(/\s+/).filter(Boolean); return photos().filter(function (p) { return ws.every(function (w) { return match(p, w); }); }); }

  // ============================================================
  // 角色
  // ============================================================
  function allChars() {
    var m = {}, out = [];
    S.CH.forEach(function (c) { if (!m[c.id]) { m[c.id] = 1; out.push(c); } });
    S.P.forEach(function (p) { if (p.del) return; p.chars.forEach(function (c) { if (!m[c.id]) { m[c.id] = 1; out.push({ id: c.id, name: c.name, ghost: true }); } }); });
    return out;
  }
  function loadChars() {
    if (!(W && W.live)) return Promise.resolve();
    return W.api('/api/characters').then(function (l) {
      S.CH = (Array.isArray(l) ? l : []).filter(function (c) { return c && c.id && c.name && c.kind !== 'npc'; }).map(function (c) { return { id: String(c.id), name: c.name, avatar: c.avatar || '' }; });
    }, function () { /* 略過 */ });
  }
  var avCache = {};
  function avatars(root) {
    $$('[data-av]', root).forEach(function (el) {
      var a = el.getAttribute('data-av'); if (!a || el.__av) return; el.__av = 1;
      var put = function (u) { el.style.backgroundImage = 'url("' + u + '")'; el.textContent = ''; };
      if (/^data:|^https?:/.test(a)) { put(a); return; }
      if (!/^\/(uploads|avatars)\//.test(a) || !(W && W.host && W.host.fetch)) return;
      if (avCache[a]) { avCache[a].then(function (u) { if (u) put(u); }); return; }
      avCache[a] = Promise.resolve(W.host.fetch(a)).then(function (r) { return r && r.ok ? r.blob() : null; }).then(function (b) { return b ? URL.createObjectURL(b) : ''; }, function () { return ''; });
      avCache[a].then(function (u) { if (u) put(u); });
    });
  }

  // ============================================================
  // 抽屜
  // ============================================================
  function sheet(html, opts) {
    opts = opts || {};
    var L = opts.mount || $('#al-layer'), sc = document.createElement('div'), el = document.createElement('div');
    sc.className = 'scrim'; el.className = 'sheet'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
    el.innerHTML = '<div class="grab"></div>' + html;
    L.appendChild(sc); L.appendChild(el);
    requestAnimationFrame(function () { requestAnimationFrame(function () { if (done) return; sc.classList.add('on'); el.classList.add('on'); }); });
    var done = false;
    function close(v) {
      if (done) return; done = true;
      sc.classList.remove('on'); el.classList.remove('on');
      setTimeout(function () { sc.remove(); el.remove(); }, 480);
      if (opts.onClose) opts.onClose(v);
    }
    sc.addEventListener('click', function () { close(); });
    var s = { el: el, close: close };
    var f = el.querySelector('input:not([type=hidden]),textarea');
    if (f && opts.focus !== false) setTimeout(function () { try { f.focus(); } catch (e) { /* 略過 */ } }, 420);
    return s;
  }
  function confirmBox(title, text, ok, danger, onOpen) {
    return new Promise(function (res) {
      var s = sheet('<h3>' + esc(title) + '</h3><p class="lead">' + esc(text) + '</p><div class="btns"><button class="pill" data-x="0">取消</button><button class="pill ' + (danger ? 'dng' : 'pri') + '" data-x="1">' + esc(ok || '確定') + '</button></div>', { onClose: function (v) { res(v === true); } });
      onOpen?.(s);
      s.el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (b) s.close(b.getAttribute('data-x') === '1'); });
    });
  }
  function prompt(title, val, ph, lead) {
    return new Promise(function (res) {
      var s = sheet('<h3>' + esc(title) + '</h3>' + (lead ? '<p class="lead">' + esc(lead) + '</p>' : '') + '<label class="fld"><span class="sr">' + esc(title) + '</span><input class="inp" maxlength="40" value="' + esc(val || '') + '" placeholder="' + esc(ph || '') + '" enterkeyhint="done"></label><div class="btns"><button class="pill" data-x="0">取消</button><button class="pill pri" data-x="1">好</button></div>', { onClose: function (v) { res(v); } });
      var inp = $('input', s.el);
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); s.close(inp.value.trim() || null); } });
      s.el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (b) s.close(b.getAttribute('data-x') === '1' ? (inp.value.trim() || null) : null); });
    });
  }
  /** 挑照片（從相簿裡選幾張） */
  function pickPhotos(title, opts) {
    opts = opts || {};
    return new Promise(function (res) {
      var l = (opts.list || photos()).filter(function (p) { return opts.video || !p.video; }), picked = [];
      var s = sheet('<h3>' + esc(title) + '</h3><p class="lead">' + esc(opts.lead || '點照片選取，選好按完成。') + '</p><div class="pick selmode">' + l.map(function (p) { return thumb(p, 'pick').replace('data-a="open"', 'data-pk="1"'); }).join('') + '</div>' +
        '<div class="btns"><button class="pill" data-x="0">取消</button><button class="pill pri" data-x="1">完成<span class="num" data-n></span></button></div>', { focus: false, onClose: function (v) { res(v === true ? picked.slice() : null); } });
      hydrate(s.el);
      s.el.addEventListener('click', function (e) {
        var t = e.target.closest('[data-pk]');
        if (t) {
          var id = t.getAttribute('data-id'), i = picked.indexOf(id);
          if (i >= 0) picked.splice(i, 1); else { if (opts.max && picked.length >= opts.max) { toast('最多選 ' + opts.max + ' 張'); return; } picked.push(id); }
          t.classList.toggle('sel', i < 0); $('[data-n]', s.el).textContent = picked.length ? '（' + picked.length + '）' : ''; vib(4); return;
        }
        var b = e.target.closest('[data-x]'); if (b) { if (b.getAttribute('data-x') === '1' && !picked.length) { toast('還沒有選照片'); return; } s.close(b.getAttribute('data-x') === '1'); }
      });
    });
  }
  function pickAlbum(title, exclude) {
    return new Promise(function (res) {
      var l = S.A.filter(function (a) { return a.kind !== 'char' && a.id !== exclude; });
      function name(a) { var p = a, n = []; while (p) { n.unshift(p.n); p = p.parent ? albumOf(p.parent) : null; } return n.join(' / '); }
      var s = sheet('<h3>' + esc(title) + '</h3><div class="sys gl" style="margin-top:12px">' + l.map(function (a) { return '<button class="row" data-al="' + a.id + '"><span class="ico">' + ic('album') + '</span><span class="t"><b>' + esc(name(a)) + '</b><small class="num">' + albumPhotos(a.id).length + ' 張</small></span></button>'; }).join('') +
        '<button class="row" data-al="+"><span class="ico" style="--c1:#CDB58A;--c2:#7A6030">' + ic('plus') + '</span><span class="t"><b>新增相冊…</b></span></button></div>', { onClose: function (v) { res(v || null); } });
      s.el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-al]'); if (!b) return;
        var id = b.getAttribute('data-al');
        if (id !== '+') { s.close(id); return; }
        s.close(); prompt('新相冊的名字', '', '例如：冬日散步').then(function (n) { if (n) DB.mkAlbum(n).then(function (a) { res(a.id); }).catch(saveError); else res(null); });
      });
    });
  }

  // ============================================================
  // 匯入
  // ============================================================
  var IMP = {};
  function importPick(preset) { IMP = preset || {}; var f = $('#al-file'); f.value = ''; f.click(); }
  function importSheet(files) {
    var pre = IMP; IMP = {};
    var kinds = (pre.kind ? [pre.kind] : []).filter(function (k) { return KN[k]; }), chars = pre.char ? [pre.char] : [], ai = false, priv = !!pre.priv;
    var cs = allChars();
    var big = files.filter(function (f) { return f.size > 200 * 1048576; });
    var s = sheet('<h3>加入 ' + files.length + ' 張</h3><p class="lead">' + (pre.album ? '放進「' + esc((albumOf(pre.album) || {}).n || '') + '」。' : '') + '保留原始檔案，可以先替它們分類（之後也能改）。' + (big.length ? '有 ' + big.length + ' 個檔案超過 200 MB，可能存不進去。' : '') + '</p>' +
      '<div class="fld"><span>分類</span><div class="chips" style="flex-wrap:wrap">' + KINDS.map(function (k) { return '<button class="pill' + (kinds.indexOf(k[0]) >= 0 ? ' on' : '') + '" data-kd="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div></div>' +
      (cs.length ? '<div class="fld"><span>和誰（角色相冊）</span><div class="chips" style="flex-wrap:wrap">' + cs.map(function (c) { return '<button class="pill' + (chars.indexOf(c.id) >= 0 ? ' on' : '') + '" data-ch="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div></div>' : '') +
      '<label class="fld"><span>地點</span><input class="inp" id="im-place" maxlength="40" placeholder="例如：新霓市、冬日咖啡廳"></label>' +
      '<label class="fld"><span>標籤（空格分開）</span><input class="inp" id="im-tags" maxlength="80" placeholder="冬天 下雪"></label>' +
      '<div class="sys gl" style="margin-top:14px"><div class="row"><span class="t"><b>AI 生成</b><small>標示生成來源，不和真實拍攝的照片混淆</small></span><button class="sw" role="switch" aria-checked="false" data-sw="ai" aria-label="AI 生成"></button></div>' +
      '<div class="row"><span class="t"><b>放進私密相冊</b><small>需要密碼才看得到</small></span><button class="sw" role="switch" aria-checked="' + priv + '" data-sw="priv" aria-label="私密"></button></div></div>' +
      '<div class="btns"><button class="pill" data-x="0">取消</button><button class="pill pri" data-x="1">加入</button></div>', { focus: false });
    s.el.addEventListener('click', function (e) {
      var k = e.target.closest('[data-kd]'), c = e.target.closest('[data-ch]'), sw = e.target.closest('[data-sw]'), x = e.target.closest('[data-x]');
      if (k) { var v = k.getAttribute('data-kd'), i = kinds.indexOf(v); if (i >= 0) kinds.splice(i, 1); else kinds.push(v); k.classList.toggle('on'); }
      if (c) { var v2 = c.getAttribute('data-ch'), j = chars.indexOf(v2); if (j >= 0) chars.splice(j, 1); else chars.push(v2); c.classList.toggle('on'); }
      if (sw) { var on = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', on); if (sw.getAttribute('data-sw') === 'ai') ai = on; else priv = on; }
      if (x) {
        if (x.getAttribute('data-x') !== '1') { s.close(); return; }
        var meta = { kind: kinds.slice(), chars: chars.map(function (id) { var ch = cs.find(function (q) { return q.id === id; }); return { id: id, name: ch ? ch.name : '' }; }), place: $('#im-place', s.el).value.trim(), tags: $('#im-tags', s.el).value.trim().split(/[\s,，、#]+/).filter(Boolean).slice(0, 12), ai: ai, priv: priv, albums: pre.album ? [pre.album] : [] };
        s.close();
        if (priv) { DB.hasLock().then(function (h) { if (!h) toast('記得到「私密相冊」設定密碼'); }); }
        runImport(files, meta);
      }
    });
  }
  function runImport(files, meta) {
    var n = 0, ok = 0, bad = 0;
    toast('加入中… 0 / ' + files.length);
    (function next() {
      if (n >= files.length) {
        toast(bad ? '加入 ' + ok + ' 張，' + bad + ' 張讀不出來' : '加入了 ' + ok + ' 張');
        return;
      }
      var f = files[n++];
      DB.add(f, JSON.parse(JSON.stringify(meta))).then(function () { ok++; }, function (e) { bad++; console.warn('[album] import', e); }).then(function () { if (n % 3 === 0) toast('加入中… ' + n + ' / ' + files.length); next(); });
    })();
  }
  function hostFetch(u, o) { if (W && W.host && W.host.fetch) return Promise.resolve(W.host.fetch(u, o)); return fetch(u, o); }
  // 連上鎖的私密照片一起比對（S.P 上鎖時不含私密的）；不然同一張會又收一份公開的
  function have(origin) { return S.P.some(function (p) { return p.origin === origin; }) || !!(S.origins && S.origins.has(origin)); }
  function knowAll() { return DB.all().then(function (rows) { S.origins = new Set(rows.map(function (p) { return p.origin; }).filter(Boolean)); }); }
  async function impCamera() {
    await knowAll();
    var roll = []; try { roll = JSON.parse(localStorage.getItem('warmth.camera.roll') || '[]') || []; } catch (e) { roll = []; }
    roll = roll.filter(function (x) { return x && /^\/uploads\//.test(x.url) && !have('cam:' + x.url); });
    if (!roll.length) { toast('相機膠卷裡沒有新照片'); return; }
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才拿得到相機照片'); return; }
    toast('從相機收進 ' + roll.length + ' 張…');
    var ok = 0;
    roll.reduce(function (pr, x) {
      return pr.then(function () {
        return hostFetch(x.url).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) {
          return DB.add(b, { at: x.at, src: 'camera', origin: 'cam:' + x.url, name: 'WARMTH 相機', kind: [] });
        }).then(function () { ok++; }, function () { /* 略過 */ });
      });
    }, Promise.resolve()).then(function () { toast('收進 ' + ok + ' 張相機照片'); });
  }
  async function impClock() {
    await knowAll();
    var l = []; try { l = JSON.parse(localStorage.getItem('warmth.clock.photos.v1') || '[]') || []; } catch (e) { l = []; }
    l = l.filter(function (x) { return x && typeof x.src === 'string' && /^data:image\//.test(x.src); });
    if (!l.length) { toast('時鐘的懷錶裡還沒有照片'); return; }
    var ok = 0;
    l.reduce(function (pr, x, i) {
      return pr.then(function () {
        if (have('clock:' + x.src.length + ':' + x.src.slice(-40))) return;
        return fetch(x.src).then(function (r) { return r.blob(); }).then(function (b) { return DB.add(b, { src: 'clock', origin: 'clock:' + x.src.length + ':' + x.src.slice(-40), name: '懷錶照片 ' + (i + 1), kind: ['anniv'] }); }).then(function () { ok++; }, function () { /* 略過 */ });
      });
    }, Promise.resolve()).then(function () { toast(ok ? '收進 ' + ok + ' 張懷錶照片' : '懷錶照片都已經在相簿裡了'); });
  }
  // ---------- 聊天圖片、AI 畫的圖：自動收、補收（os/album-auto.js） ----------
  var AU = window.WarmthAlbumAuto;
  function autoText(r) {
    return (r.got ? '收進 ' + r.got + ' 張' : '沒有新的圖片') + (r.lost ? '，' + r.lost + ' 張的原檔已經不在了' : '') + (r.bad ? '，' + r.bad + ' 張沒讀到，下次再試' : '') + (r.full ? '。裝置空間不夠，先停下來了' : '');
  }
  function autoPaint(s) {
    S.AU = s;
    $$('[data-auto-sub]').forEach(function (e) { e.textContent = autoSub(); });
    $$('[data-auto-sw]').forEach(function (e) { e.setAttribute('aria-checked', String(!!s.on)); });
  }
  function autoSub() {
    var s = S.AU;
    if (!s || !s.on) return '關著。新的聊天圖片、AI 畫的圖不會自己進來';
    return '開著。打開相簿時收：' + [s.chat && '聊天圖片', s.drawn && 'AI 畫的圖'].filter(Boolean).join('、');
  }
  async function autoRun(quiet) {
    if (!AU || !(W && W.live) || AU.busy()) return;
    try {
      var s = await AU.state(); autoPaint(s);
      if (!s.on || document.hidden || privacyGate) return;
      var r = await AU.run({ stopped: function () { return document.hidden || !S.AU.on; } });
      if (r.got || r.full) toast('自動' + autoText(r)); else if (!quiet) toast(autoText(r));
    } catch (e) { if (!quiet) toast(e && e.message ? e.message : '讀不到聊天'); }
  }
  async function autoToggle() {
    if (!AU || !(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才能設定'); return; }
    var s = await AU.state();
    if (s.on) {
      if (!await confirmBox('關掉自動收？', '之後的新圖不會自己進相簿。已經收進來的都留著。', '關掉')) return;
      autoPaint(await AU.set({ on: false })); toast('自動收關掉了'); return;
    }
    var box = sheet('<h3>自動收進相簿</h3><p class="lead">打開之後，每次進相簿就把新的圖另存一份進來。聊天裡的原圖不會動。</p>' +
      '<label class="row au-ck"><input type="checkbox" data-k="chat"' + (s.chat ? ' checked' : '') + '><span class="t"><b>聊天圖片</b><small>你傳的、TA 傳的。TA 傳的會標「AI」</small></span></label>' +
      '<label class="row au-ck"><input type="checkbox" data-k="drawn"' + (s.drawn ? ' checked' : '') + '><span class="t"><b>AI 畫的圖</b><small>TA 拍的照片，一律標「AI」</small></span></label>' +
      '<ul class="au-n"><li>放在一般相簿。不想被看到的，自己移到私密相冊；移過去的不會又冒出來一張。</li><li>貼圖、語音、頭像、給 TA 看過就刪的螢幕畫面都不收。</li><li>你刪掉的不會再收回來。</li>' +
      '<li>會多佔這台裝置的空間' + (S.PR.cloud ? '，也會跟著雲端相簿備份' : '') + '。</li></ul>' +
      '<div class="btns"><button class="pill" data-x="0">先不要</button><button class="pill pri" data-x="1">打開</button></div>', { focus: false });
    box.el.addEventListener('click', async function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      if (b.getAttribute('data-x') === '0') { box.close(); return; }
      var c = $('[data-k=chat]', box.el).checked, d = $('[data-k=drawn]', box.el).checked;
      if (!c && !d) { toast('至少選一種'); return; }
      try { autoPaint(await AU.set({ on: true, chat: c, drawn: d })); } catch (x) { saveError(x); return; }
      box.close(); toast('打開了，之後的新圖會收進來', { n: '以前的也收', go: impChat });
    });
  }
  async function impChat() {
    if (!AU || !(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才拿得到聊天圖片'); return; }
    var st = 'ask', halt = false, back = false;
    var box = sheet('<h3>把以前的圖收進來</h3><div data-b></div>', { focus: false, onClose: function () { halt = true; } }), at = $('[data-b]', box.el);
    function ask() {
      st = 'ask';
      at.innerHTML = '<p class="lead">從最新的聊天一路往回找，多久以前的都算。TA 傳的、TA 拍的會標「AI」。收過的不會重複' + (S.PR.cloud ? '；你開著雲端相簿，收進來的也會備份上去' : '') + '。</p>' +
        '<div class="btns"><button class="pill" data-x="no">先不要</button><button class="pill pri" data-x="go">開始收</button></div>';
    }
    async function go() {
      st = 'run'; halt = false;
      at.innerHTML = '<p class="lead" role="status" aria-live="polite" data-p>正在找…</p><div class="btns"><button class="pill" data-x="stop">停下來</button></div>';
      var r, err = '';
      try { r = await AU.run({ all: true, back: back, chat: true, drawn: true, stopped: function () { return halt; }, progress: function (x) { var p = $('[data-p]', at); if (p) p.textContent = '已經收進 ' + x.got + ' 張，看過 ' + x.looked + ' 則有圖的訊息'; } }); }
      catch (e) { err = e && e.message ? e.message : '讀不到聊天'; }
      if (!box.el.isConnected) { if (r && r.got) toast(autoText(r)); return; }
      st = 'done';
      at.innerHTML = '<p class="lead" role="status">' + esc(err || (r.stopped ? '停下來了。已經' + (r.got ? '收進 ' + r.got + ' 張，都留著' : '看過一部分，還沒收到圖') + '。' : autoText(r) + '。')) + '</p>' +
        (r && r.gone && !back ? '<p class="muted" style="font-size:13px;line-height:1.6;margin:0 2px 12px">有 ' + r.gone + ' 張是你以前從相簿刪掉的，這次沒有收。</p>' : '') +
        '<div class="btns">' + (r && r.gone && !back ? '<button class="pill" data-x="back">也收回來</button>' : err || r.stopped || r.bad ? '<button class="pill" data-x="go">再試一次</button>' : '') + '<button class="pill pri" data-x="no">好</button></div>';
    }
    box.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-x]'); if (!b) return;
      var x = b.getAttribute('data-x');
      if (x === 'no') box.close(); else if (x === 'stop') halt = true; else if (st !== 'run') { back = x === 'back'; go(); }
    });
    ask();
  }

  // ---------- 角色自己拍的照片（後端 ai_photos；用使用者在「AI 設定 → 生圖」填的服務，只拍景物、不拍人臉） ----------
  function charPhotoAdd(c, x) {
    if (have('chat:' + x.url)) return Promise.resolve(false);
    return hostFetch(x.url).then(function (r) { if (!r || !r.ok) throw new Error('x'); return r.blob(); }).then(function (b) {
      return DB.add(b, { at: x.createdAt || Date.now(), src: 'char', origin: 'chat:' + x.url, kind: ['daily'], ai: true, chars: [{ id: String(c.id), name: c.name }], name: c.name + ' 拍的照片', note: x.caption || '' });
    }).then(function () { return true; });
  }
  function impCharPhotos(id) {
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才拿得到 TA 的照片'); return; }
    var c = charOf(id) || { id: id, name: 'TA' };
    toast('讀取 ' + c.name + ' 的照片…');
    knowAll().then(function () { return W.api('/api/characters/' + encodeURIComponent(id) + '/photos'); }).then(function (l) {
      l = (Array.isArray(l) ? l : []).filter(function (x) { return x && x.url && !have('chat:' + x.url); });
      if (!l.length) { toast(c.name + ' 沒有新的照片'); return; }
      var ok = 0;
      return l.reduce(function (pr, x) { return pr.then(function () { return charPhotoAdd(c, x).then(function (y) { if (y) ok++; }, function () { /* 略過 */ }); }); }, Promise.resolve())
        .then(function () { toast('收進 ' + ok + ' 張 ' + c.name + ' 拍的照片'); });
    }, function (e) { toast(e && e.message ? e.message : '讀不到'); });
  }
  var SCENES = ['今天的早餐', '窗外的天空', '書桌一角', '散步路上看到的花', '傍晚的街道', '咖啡店的窗邊', '雨天的玻璃', '睡前的檯燈'];
  function takePhoto(id) {
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才能請 TA 拍照'); return; }
    var c = charOf(id) || { id: id, name: 'TA' };
    var s = sheet('<h3>請 ' + esc(c.name) + ' 拍一張</h3><p class="lead">TA 會用自己的視角拍下眼前的東西（只拍景物，不拍人臉）。照片由 AI 生成，會標上「AI」。用的是你在「AI 設定 → 生圖」填的服務，每天有次數上限。</p>' +
      '<div class="chips wrap">' + ['讓 TA 自己決定'].concat(SCENES).map(function (t, i) { return '<button class="pill' + (i ? '' : ' on') + '" data-sc="' + esc(i ? t : '') + '">' + esc(t) + '</button>'; }).join('') + '</div>' +
      '<label class="fld" style="margin-top:12px;display:block"><span class="sr">想看什麼</span><input class="inp" id="tp-in" maxlength="60" placeholder="或寫想看的畫面，例如：你今天吃的午餐"></label>' +
      '<button class="pill pri wide" data-x="go" style="margin-top:14px">' + ic('cam') + '請 TA 拍</button><p class="muted" id="tp-st" style="font-size:12px;margin:10px 2px 0;min-height:1.4em;line-height:1.6"></p>');
    var pick = '';
    s.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-sc]');
      if (b) { pick = b.getAttribute('data-sc'); $$('[data-sc]', s.el).forEach(function (x) { x.classList.toggle('on', x === b); }); $('#tp-in', s.el).value = ''; return; }
      var btn = e.target.closest('[data-x="go"]');
      if (!btn) return;
      var st = $('#tp-st', s.el), want = $('#tp-in', s.el).value.trim() || pick;
      btn.disabled = true;
      st.textContent = want ? 'TA 正在拍…（生成一張圖大約要 10–40 秒）' : 'TA 在想要拍什麼…';
      // 讓 TA 用自己的口吻決定拍什麼：一句畫面描述＋一句說明
      var plan = W.api('/api/characters/' + encodeURIComponent(id)).catch(function () { return { name: c.name }; }).then(function (ch) {
        if (ch && ch.name) c = { id: id, name: ch.name };
        var d = (ch && ch.data) || {}, prof = ['名字：' + (ch.name || c.name)];
        ['persona', 'personality', 'occupation', 'relation'].forEach(function (k) { if (d[k] && typeof d[k] === 'string') prof.push(k + '：' + d[k].slice(0, 200)); });
        return W.api('/api/ai/design', { body: { fast: true, maxTokens: 200, system: '你在扮演這個角色。使用者請你用手機拍一張你現在眼前的東西給他看。只拍景物、食物、物品或風景，不能拍到任何人、臉或手。只輸出 JSON：{"desc":"照片畫面，一句話，具體寫出拍到什麼、光線與地點","caption":"你配的一句話，角色口吻，20 字以內"}\n' + prof.join('\n') + '\n現在時間：' + ymdZh(Date.now()) + ' ' + hm(Date.now()), prompt: want ? '想看：' + want : '隨你拍一張今天的日常' } });
      }).then(function (r) {
        var m = /\{[\s\S]*\}/.exec(String((r && r.text) || '')), j = null; try { j = m ? JSON.parse(m[0]) : null; } catch (x) { j = null; }
        return { desc: String((j && j.desc) || want || SCENES[Math.floor(Math.random() * SCENES.length)]), caption: String((j && j.caption) || '') };
      }, function () { return { desc: want || SCENES[0], caption: '' }; });
      plan.then(function (pl) {
        st.textContent = 'TA 正在拍：' + pl.desc.slice(0, 40) + '…（大約 10–40 秒）';
        return W.api('/api/characters/' + encodeURIComponent(id) + '/photos/take', { body: { desc: pl.desc } }).then(function (x) {
          return charPhotoAdd(c, { url: x.url, createdAt: x.createdAt, caption: pl.caption || x.caption }).then(function () {
            var p = S.P.filter(function (q) { return q.origin === 'chat:' + x.url; })[0];
            s.close(); toast(c.name + ' 拍好了');
            if (p) openViewer([p.id], 0);
          });
        });
      }).catch(function (e) {
        btn.disabled = false;
        st.textContent = e && e.message ? e.message : '沒有拍成功';
      });
    });
  }

  // ============================================================
  // 選取模式（批次管理）
  // ============================================================
  function selRoot() { return stack.length ? stack[stack.length - 1].el : $('.al-tab.on'); }
  function startSel() {
    S.sel = { ids: new Set(), root: selRoot() };
    S.sel.root.classList.add('selmode');
    var bar = $('#al-selbar');
    bar.className = 'al-selbar gl on'; bar.setAttribute('aria-hidden', 'false');
    var inAlb = stack.length && stack[stack.length - 1].key.indexOf('album:') === 0;
    var inTrash = stack.length && stack[stack.length - 1].key === 'sys:trash';
    bar.innerHTML = '<div class="sb-top"><b data-n>選取照片</b><button class="pill" data-a="sAll">全選</button><button class="pill" data-a="endSel">完成</button></div><div class="sb-acts">' + (inTrash ? '<button class="ib" data-a="sRestore" aria-label="還原">' + ic('recent') + '</button><button class="ib" data-a="sDestroy" aria-label="永久刪除" style="color:#FF9AAE">' + ic('trash') + '</button>' :
      '<button class="ib" data-a="sAdd" aria-label="加入相冊（複製）">' + ic('copy') + '</button>' + (inAlb ? '<button class="ib" data-a="sMove" aria-label="移到別的相冊">' + ic('move') + '</button>' : '') +
      '<button class="ib" data-a="sFav" aria-label="收藏">' + ic('heart') + '</button><button class="ib" data-a="sShare" aria-label="傳給 TA">' + ic('chat') + '</button><button class="ib" data-a="sExport" aria-label="匯出">' + ic('down') + '</button><button class="ib" data-a="sDel" aria-label="刪除" style="color:#FF9AAE">' + ic('trash') + '</button>') + '</div>';
    $('#al-nav').classList.add('away');
    selCount();
  }
  function endSel() {
    if (!S.sel) return;
    if (S.sel.root) { S.sel.root.classList.remove('selmode'); $$('.th.sel', S.sel.root).forEach(function (t) { t.classList.remove('sel'); }); }
    S.sel = null;
    var bar = $('#al-selbar'); bar.classList.remove('on'); bar.setAttribute('aria-hidden', 'true');
    nav();
  }
  function selCount() {
    var n = S.sel ? S.sel.ids.size : 0, el = $('#al-selbar [data-n]');
    if (el) el.textContent = n ? '已選 ' + n + ' 張' : '選取照片';
    $$('#al-selbar .ib').forEach(function (b) { b.disabled = !n; });
  }
  function selIds() { return S.sel ? Array.from(S.sel.ids) : []; }

  // ============================================================
  // 06｜檢視器
  // ============================================================
  var V = null;
  function openViewer(ids, i, source) {
    const selected=ids[i], row=DB.byId(selected);
    if (!allowedPhoto(row) || privacyGate || !albumCurrent()) return;
    const trash=!!row.del;
    if(trash && !source?.closest('[data-key="sys:trash"]'))return;
    ids=ids.filter(id=>{
      const p=DB.byId(id);
      return allowedPhoto(p) && !!p.del===trash;
    });
    i=ids.indexOf(selected);
    if(i<0)return;
    if(V)closeViewer();
    var el = document.createElement('div'); el.className = 'vw'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', '照片檢視');
    el.innerHTML = '<div class="track"></div><canvas class="fx" aria-hidden="true"></canvas><div class="ui vt"><button class="ib" data-v="close" aria-label="關閉">' + ic('x') + '</button>' +
      '<button class="ib turn" data-v="prev" aria-label="上一張">' + ic('back') + '</button>' +
      '<span class="c" aria-live="polite" aria-atomic="true"><b></b><small></small></span>' +
      '<button class="ib turn" data-v="next" aria-label="下一張">' + ic('back') + '</button>' +
      '<button class="ib" data-v="more" aria-label="更多">' + ic('more') + '</button></div>' +
      '<div class="ui vb"></div>';
    $('#al-layer').appendChild(el);
    V = { el,ids,i,source,trash,batch:0,z:1,fx:'' };
    el.tabIndex=-1;
    syncEffects();
    vSlides(); vInfo();
    requestAnimationFrame(function () {
      if (V?.el!==el || privacyGate || !albumCurrent())return;
      el.classList.add('on');
      el.focus({preventScroll:true});
    });
    vGestures();
    $('#al-nav').classList.add('away');
  }
  // #photo=<代號>：從「我的空間」的作品集過來，直接看那一張。私密、刪掉的照原本的規則不開
  function openLinked() {
    var m = /^#photo=([\w.%:-]{1,120})$/.exec(location.hash), id = '';
    try { id = m ? decodeURIComponent(m[1]) : ''; } catch (e) { id = ''; }
    if (!id) return;
    var p = DB.byId(id);
    if (!p || p.del || !allowedPhoto(p)) { toast('這張照片不在這台裝置，或已經移除、上鎖了'); return; }
    if (V) closeViewer();
    openViewer([id], 0);
  }
  window.addEventListener('hashchange', function () { if (S.ready) openLinked(); });
  // 聊天室「TA 的世界 → 回憶相冊」：sessionStorage「warmth.album.char」＝角色 id，直接翻到這位的相冊；用過就拿掉
  function openChar() {
    var id = ''; try { id = sessionStorage.getItem('warmth.album.char') || ''; if (id) sessionStorage.removeItem('warmth.album.char'); } catch (e) { id = ''; }
    if (!id || !charOf(id)) return;
    if (V) closeViewer();
    if (!stack.length || stack[stack.length - 1].key !== 'char:' + id) push('char:' + id);
  }
  document.addEventListener('wos:shown', function () { if (S.ready) openChar(); });
  function vStill() { return calmAlbum?.matches || window.WarmthMotion?.still?.(); }
  function clearSlides(el) {
    for(const node of el.querySelectorAll('.track img[data-vi],.track video[data-vid]')) {
      if (node.tagName==='VIDEO') { node.pause(); node.removeAttribute('src'); node.load(); }
      if (node.__preview) { URL.revokeObjectURL(node.__preview); node.__preview='';node.removeAttribute('src'); }
    }
  }
  function closeViewer(fromButton) {
    const view=V;
    if (!view) return;
    const el=view.el, im=vImg();
    view.reset?.();
    stopTurn(view);
    fxStop();
    V=null;
    el.inert=true;
    for (const video of el.querySelectorAll('video'))video.pause();
    const linked=fromButton && im && view.source?.dataset.id===view.ids[view.i] &&
      albumCurrent() && albumVisible && !privacyGate && window.WarmthMotion?.collapseImage?.(im);
    el.classList.remove('on');
    syncEffects();
    if(view.source?.isConnected && fromButton && !privacyGate)view.source.focus({preventScroll:true});
    function dispose(){ clearSlides(el);el.remove(); }
    if(linked)linked.finished.then(dispose,dispose);
    else if(vStill() || !fromButton)dispose();
    else setTimeout(dispose,300);
    nav();
  }
  function stopTurn(view) {
    clearTimeout(view.turn?.timer);
    view.turn=null;
  }
  function vSlides(refreshOnly,rotating=false) {
    const view=V, tr=$('.track',view.el), batch=++view.batch;
    stopTurn(view);
    view.reset?.();
    // On a normal swipe two of the three pictures are already decoded.
    // Reuse only public images within this viewer, never across a refresh,
    // a permission change or a different revision of the same file.
    const keep=new Map();
    if(rotating && !view.trash)for(const node of tr.querySelectorAll('img[data-vi]')) {
      const id=node.dataset.vi, p=DB.byId(id);
      if(!node.__verify || !node.__preview || !node.naturalWidth || node.style.visibility ||
          !p || p.priv || p.del || !view.ids.slice(view.i?view.i-1:0,view.i+2).includes(id))continue;
      node.remove();
      node.style.visibility='hidden';
      node.style.transform='';
      keep.set(id,node);
    }
    clearSlides(tr);
    tr.replaceChildren();
    for(let k=-1;k<=1;k++) {
      const slide=document.createElement('div');
      slide.className='slide';
      slide.dataset.k=k;
      tr.appendChild(slide);
      const id=view.ids[view.i+k], p=id && DB.byId(id);
      if(!allowedPhoto(p) || !!p.del!==view.trash)continue;
      const node=keep.get(id)||document.createElement(p.video?'video':'img');
      if(p.video) {
        node.playsInline=true;
        node.controls=true;
        node.dataset.vid=id;
      } else {
        node.alt=p.note||md(p.at);
        node.draggable=false;
        node.dataset.vi=id;
      }
      slide.appendChild(node);
    }
    tr.style.transition='none';
    tr.style.transform='translateX(-100%)';
    const center=vImg();
    for(const node of tr.querySelectorAll('[data-vi],[data-vid]')) {
      const id=node.dataset.vi||node.dataset.vid, which=node.dataset.vi?'f':'o';
      // A result can arrive after another photo, a close, or a lock. Only
      // the three mounted slides own these URLs. Other app caches are untouched.
      const current=()=>V===view && batch===view.batch && !privacyGate && albumCurrent() &&
        node.isConnected && allowedPhoto(DB.byId(id)) && !!DB.byId(id).del===view.trash;
      if(keep.get(id)===node) {
        // Verify again in IndexedDB before painting. A storage notification
        // from the other tab can arrive after the user releases the pointer.
        node.__verify().then(()=>{
          if(current())node.style.visibility='';
        }).catch(()=>{
          if(V!==view || batch!==view.batch)return;
          ++view.batch;
          clearSlides(tr);
          if(DB.recheck)DB.recheck();
          else checkChangedPhotos();
        });
        continue;
      }
      if(node.dataset.vi && !view.trash && !DB.byId(id)?.priv && DB.permission)
        node.__verify=DB.permission([id]);
      (DB.previewBlob?DB.previewBlob(id,which):DB.url(id,which)).then(asset=>{
        if(!asset || !current())return;
        node.src=typeof asset==='string'?asset:(node.__preview=URL.createObjectURL(asset));
        if(batch===1 && node===center && view.source?.dataset.id===id && !view.touched)
          window.WarmthMotion?.expandImage?.(node,view.source);
      }).catch(()=>{if(current() && node===center)toast('讀取圖片失敗，請重新開啟照片。');});
    }
    view.z=1;view.px=0;view.py=0;
    const p=cur();
    if (p && !p.del && !refreshOnly) DB.markViewed(p.id).catch(function () { /* 略過 */ });
  }
  function vInfo() {
    var p = DB.byId(V.ids[V.i]); if (!p) { closeViewer(); return; }
    for(const button of V.el.querySelectorAll('.vt .turn')) {
      button.hidden=V.ids.length<=1;
      button.disabled=button.dataset.v==='prev'?V.i===0:V.i===V.ids.length-1;
    }
    $('.vt b', V.el).textContent = md(p.at);
    $('.vt small', V.el).textContent = hm(p.at) + (p.place ? ' · ' + p.place : '') + '  ' + (V.i + 1) + ' / ' + V.ids.length;
    var old = $('.aitag', V.el); if (old) old.remove();
    if (p.ai) V.el.insertAdjacentHTML('beforeend', '<div class="ui aitag">AI 生成 · ' + esc(p.src === 'chat' ? '角色傳來' : '生成來源已標示') + '</div>');
    var vb = $('.vb', V.el);
    if (p.del) {
      vb.innerHTML = '<p class="muted" style="text-align:center;font-size:13px;margin:0 0 12px">已刪除 · 還剩 ' + Math.max(0, Math.ceil((DB.KEEP_DEL - (Date.now() - p.del)) / DB.DAY)) + ' 天</p><div class="tools"><button data-v="restore">' + ic('recent') + '還原</button><button class="del" data-v="destroy">' + ic('trash') + '永久刪除</button></div>';
      return;
    }
    vb.innerHTML = (V.fxOpen ? '<div class="fxbar">' + [['', '無'], ['snow', '飄雪'], ['sakura', '落櫻'], ['rain', '雨滴'], ['star', '星光']].map(function (f) { return '<button class="pill' + (V.fx === f[0] ? ' on' : '') + '" data-v="fx" data-fx="' + f[0] + '">' + f[1] + '</button>'; }).join('') + '</div>' : '') +
      '<div class="stars" role="group" aria-label="星級">' + [1, 2, 3, 4, 5].map(function (n) { return '<button data-v="star" data-n="' + n + '" class="' + (p.stars >= n ? 'on' : '') + '" aria-label="' + n + ' 星"><svg viewBox="0 0 24 24"><path d="' + I.star + '"/></svg></button>'; }).join('') + '</div>' +
      '<button class="note gl" data-v="note"><small>照片備註</small><p class="' + (p.note ? '' : 'ph') + '">' + esc(p.note || '寫一句話記住這一刻…') + '</p>' +
      ((p.tags.length || p.chars.length || p.kind.length) ? '<span class="tg">' + p.chars.map(function (c) { return '<span>和 ' + esc(c.name) + '</span>'; }).join('') + p.kind.map(function (k) { return '<span>' + esc(KN[k] || k) + '</span>'; }).join('') + p.tags.map(function (t) { return '<span>#' + esc(t) + '</span>'; }).join('') + '</span>' : '') + '</button>' +
      '<div class="tools"><button data-v="share">' + ic('share') + '分享</button><button class="fav' + (p.fav ? ' on' : '') + '" data-v="fav" aria-pressed="' + !!p.fav + '">' + ic('heart') + '收藏</button>' +
      (p.video ? '' : '<button data-v="edit">' + ic('edit') + '編輯</button>') + '<button data-v="info">' + ic('info') + '資訊</button><button class="del" data-v="del">' + ic('trash') + '刪除</button></div>';
  }
  function vGo(d) {
    const view=V;
    if (!view || privacyGate || !albumCurrent()) return;
    view.turn?.finish();
    const index=view.i+d, target=view.ids[index];
    if (!target) { vSnap(); return; }
    const tr=$('.track',view.el), ms=(vStill() || window.WarmthMotion?.gestures?.()===false)?0:(window.WarmthMotion?.ms('page')??300);
    const turn=view.turn={finish(){
      if (V!==view || view.turn!==turn)return;
      stopTurn(view);
      const row=DB.byId(target);
      if (view.ids[index]!==target || !allowedPhoto(row) || !!row.del!==view.trash ||
          !albumCurrent() || privacyGate) { vSnap();return; }
      view.i=index;
      vSlides(false,true);vInfo();
    }};
    if(!ms){turn.finish();return;}
    tr.style.transition='transform '+ms+'ms cubic-bezier(.2,.9,.2,1)';
    tr.style.transform='translateX('+(-100-d*100)+'%)';
    turn.timer=setTimeout(turn.finish,ms);
  }
  function vSnap() {
    const tr=$('.track', V.el);
    tr.style.transition=vStill() || window.WarmthMotion?.gestures?.()===false?'none':'transform .25s cubic-bezier(.2,.9,.2,1)';
    tr.style.transform='translateX(-100%)';
    V.el.style.background='';
  }
  function vImg() { return $('.slide[data-k="0"] img', V.el); }
  function vGestures() {
    const view=V, el=view.el, tr=$('.track',el);
    const motion=window.WarmthMotion, points=new Map();
    let finger,axis,pinch,frame=0,tapT=0,lastTap=0,bounds;
    const clamp=(n,limit)=>Math.max(-limit,Math.min(limit,n));
    const stillHere=()=>V===view && !privacyGate && albumVisible && albumCurrent();
    function stopFrame() { cancelAnimationFrame(frame);frame=0; }
    function reset() {
      stopFrame();
      clearTimeout(tapT);
      lastTap=0;
      const ids=[...points.keys()];
      points.clear();
      for(const id of ids)if(el.hasPointerCapture?.(id))el.releasePointerCapture(id);
      finger=axis=pinch=null;
      tr.querySelector('.drag')?.classList.remove('drag');
      el.style.background='';
    }
    view.reset=reset;
    function zoom(z,px=0,py=0,drag=false) {
      const im=vImg();
      if(!im)return;
      const {w,h,iw,ih}=bounds;
      view.z=Math.max(1,Math.min(4,z));
      view.px=clamp(px,Math.max(0,(iw*view.z-w)/2));
      view.py=clamp(py,Math.max(0,(ih*view.z-h)/2));
      im.classList.toggle('drag',drag);
      im.style.transform='translate3d('+view.px+'px,'+view.py+'px,0) scale('+view.z+')';
    }
    function pair() {
      const [a,b]=points.values();
      return {d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),x:(a.x+b.x)/2,y:(a.y+b.y)/2};
    }
    function paint() {
      frame=0;
      if (!stillHere() || !finger)return;
      if (pinch) {
        const p=pair(),z=Math.max(1,Math.min(4,pinch.z*p.d/pinch.d));
        const x=p.x-bounds.cx-(pinch.x-bounds.cx-pinch.px)*z/pinch.z;
        const y=p.y-bounds.cy-(pinch.y-bounds.cy-pinch.py)*z/pinch.z;
        zoom(z,x,y,true);
        return;
      }
      const {dx,dy}=finger;
      if(!axis)return;
      if(axis==='pan'){zoom(view.z,finger.px+dx,finger.py+dy,true);return;}
      tr.style.transition='none';
      if (axis==='y') {
        const offset=dy>=0?dy:rubber(dy);
        tr.style.transform='translate3d(-100%,'+offset+'px,0) scale('+Math.max(.82,1-Math.max(0,offset)/1500)+')';
        el.style.background='rgba(3,5,13,'+Math.max(.38,1-Math.max(0,offset)/420)+')';
      } else {
        const off=(!view.i && dx>0 || view.i===view.ids.length-1 && dx<0)?rubber(dx):dx;
        tr.style.transform='translate3d(calc(-100% + '+off+'px),0,0)';
      }
    }
    function rubber(v) { return motion?.rubber(v,90)??v/(1+Math.abs(v)/90); }
    function cancel(e) {
      if (e && !points.has(e.pointerId))return;
      if(!finger)return;
      if(V===view && (pinch || axis==='pan'))zoom(finger.z,finger.px,finger.py);
      reset();
      if(V===view)vSnap();
    }
    view.suspend=()=>{
      cancel();
      reset();
      if(view.turn) {stopTurn(view);vSnap();}
      for(const vid of tr.querySelectorAll('video'))vid.pause();
    };
    el.addEventListener('pointerdown',e=>{
      if(!stillHere() || e.button!==0 || e.target.closest('.vb,.vt,video'))return;
      if(points.size>=2){cancel();return;}
      if(!points.size){
        view.turn?.finish();
        const im=vImg(),r=tr.getBoundingClientRect();
        if(im) {
          if(motion?.takeImage(im)){
            im.style.transition='';
            im.style.transform='';
          }
        }
        view.touched=true;
        bounds={cx:r.left+r.width/2,cy:r.top+r.height/2,w:r.width,h:r.height,
          iw:im?.offsetWidth||0,ih:im?.offsetHeight||0};
        finger={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,
          px:view.px,py:view.py,z:view.z,
          follow:motion?.gestures?.(e.target)!==false && !vStill()};
        if(finger.follow)finger.meter=motion?.pointer(e);
        axis=null;
      }
      try{el.setPointerCapture(e.pointerId);}catch{}
      points.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(points.size===2) {
        clearTimeout(tapT);lastTap=0;stopFrame();
        pinch={...pair(),z:view.z,px:view.px,py:view.py};
        vSnap();
      }
    });
    function sample(e) {
      if(!finger || !points.has(e.pointerId))return false;
      points.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(!pinch) {
        finger.dx=e.clientX-finger.x;
        finger.dy=e.clientY-finger.y;
        const x=Math.abs(finger.dx),y=Math.abs(finger.dy);
        if(!axis && Math.max(x,y)>6) {
          clearTimeout(tapT);lastTap=0;
          axis=view.z>1?'pan':x>=y?'x':'y';
        }
      }
      return true;
    }
    el.addEventListener('pointermove',e=>{
      if(!stillHere() || !sample(e))return;
      if(!finger.follow && !pinch && axis!=='pan')return;
      finger.meter?.move(e);
      if(!frame)frame=requestAnimationFrame(paint);
    });
    el.addEventListener('pointerup',e=>{
      if(!stillHere() || !sample(e))return;
      stopFrame();
      if(pinch || axis==='pan') {
        paint();reset();
        if(view.z<1.05)zoom(1);
        return;
      }
      const {dx,dy,meter}=finger,dir=axis;
      const {vx,vy}=meter?.speed(e) || {vx:0,vy:0};
      points.clear();finger=null;axis=null;
      if(!dir) {
        const now=Date.now();
        if(lastTap && now-lastTap<300) {
          clearTimeout(tapT);lastTap=0;
          if(view.z>1)zoom(1);
          else zoom(2.4,(bounds.cx-e.clientX)*1.4,(bounds.cy-e.clientY)*1.4);
        }else{
          lastTap=now;
          tapT=setTimeout(()=>{if(stillHere())el.classList.toggle('hide');},300);
        }
        return;
      }
      if(dir==='y' && (dy>110 || dy>48 && vy>.62) && vy>-.42) {closeViewer(true);return;}
      const speed=Math.sign(dx)*vx;
      if(dir==='x' && ((Math.abs(dx)>30 && speed>.65) || (Math.abs(dx)>60 && speed>-.42)))
        vGo(dx<0?1:-1);
      else vSnap();
    });
    for(const name of ['pointercancel','lostpointercapture'])el.addEventListener(name,cancel);
    el.addEventListener('click',e=>{
      const b=e.target.closest('[data-v]');
      if(!b || !stillHere())return;
      if(b.dataset.v==='prev' || b.dataset.v==='next') {
        if(!b.disabled)vGo(b.dataset.v==='prev'?-1:1);
        return;
      }
      if(b.dataset.v!=='close' && view.turn){stopTurn(view);vSnap();}
      vAct(b.dataset.v,b);
    });
    el.addEventListener('keydown',e=>{
      if(!stillHere() || e.target.closest('video,input,textarea') || e.isComposing || e.defaultPrevented)return;
      if(e.key==='Tab')el.classList.remove('hide');
      if(e.key==='ArrowRight')vGo(1);
      else if(e.key==='ArrowLeft')vGo(-1);
      else if(e.key==='Escape')closeViewer(true);
      else return;
      e.preventDefault();
      e.stopPropagation();
    });
  }
  function cur() { return V && DB.byId(V.ids[V.i]); }
  function saveError(e){
    toast(e?.message||'沒有存入相簿，請重新整理後再試');
  }
  function removeFromViewer(view,id) {
    if(!V || !albumCurrent() || privacyGate)return;
    // A delayed mutation belongs to the requested photo, never to whichever
    // slot happens to be selected when IndexedDB finishes.
    if(V!==view) {
      const row=DB.byId(id);
      if(!V.ids.includes(id) || (allowedPhoto(row) && !!row.del===V.trash))return;
      view=V;
    }
    const at=view.ids.indexOf(id);
    if(at<0)return;
    const changed=at===view.i;
    view.ids.splice(at,1);
    if(!view.ids.length){closeViewer();return;}
    view.i=at<view.i?view.i-1:Math.min(view.i,view.ids.length-1);
    vSlides(!changed);vInfo();
  }
  function vAct(a, b) {
    var p = cur(); if (!p && a !== 'close') return;
    const view=V;
    if (a === 'close') closeViewer(true);
    else if (a === 'fav') { DB.put({...p,fav:!p.fav}).then(function(){
      if (V!==view || cur()?.id!==p.id || privacyGate || !albumCurrent()) return;
      if (p.fav) { var h = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); h.setAttribute('viewBox', '0 0 24 24'); h.setAttribute('class', 'heart'); h.innerHTML = '<path d="' + I.heart + '"/>'; V.el.appendChild(h); setTimeout(function () { h.remove(); }, 900); vib(8); } vInfo(); }).catch(saveError); }
    else if (a === 'star') { var n = +b.getAttribute('data-n'); DB.put({...p,stars:p.stars===n?0:n}).then(function(){if(V===view&&cur()?.id===p.id&&!privacyGate&&albumCurrent()){vInfo();vib(4);}}).catch(saveError); }
    else if (a === 'note') editDetails(p);
    else if (a === 'info') infoSheet(p);
    else if (a === 'share') shareSheet([p.id]);
    else if (a === 'edit') { if (window.AL && AL.edit) AL.edit(p.id); }
    else if (a === 'del') DB.trash([p.id]).then(()=>{
      if (!albumCurrent() || privacyGate)return;
      toast('已移到最近刪除', { n:'復原',go:()=>DB.restore([p.id]).catch(saveError) });
      removeFromViewer(view,p.id);
    }).catch(saveError);
    else if (a === 'restore') DB.restore([p.id]).then(()=>{
      if (!albumCurrent() || privacyGate)return;
      toast('已還原');removeFromViewer(view,p.id);
    }).catch(saveError);
    else if (a === 'destroy') confirmBox('永久刪除這張照片？','刪除後就找不回來了。','永久刪除',true).then(ok=>{
      if (ok && V===view && cur()?.id===p.id && albumCurrent() && !privacyGate)
        return DB.destroy([p.id]).then(()=>removeFromViewer(view,p.id));
    }).catch(saveError);
    else if (a === 'fx') { V.fx = b.getAttribute('data-fx'); fxRun(V.fx); vInfo(); }
    else if (a === 'more') moreSheet(p);
  }
  function moreSheet(p) {
    var s = sheet('<h3>更多</h3><div class="sys gl" style="margin-top:10px">' +
      mrow('m:fx', '動態效果', '飄雪、落櫻、雨滴、星光（只在看照片時顯示）', 'snow', '#AEC8F5', '#4A5F8E') +
      mrow('m:album', '加入相冊', '可以同時在好幾本相冊裡', 'album', '#6FB4FF', '#3B5BB8') +
      mrow('m:widget', '設為桌面拍立得', '放到主畫面的相框小組件', 'pol', '#E9D9B8', '#8A7A5A') +
      mrow('m:wall', '設為主畫面桌布', '', 'wall', '#7FA8E0', '#34507F') +
      mrow('m:cover', '設為相冊封面', '', 'photo', '#CDB58A', '#7A6030') +
      (p.video ? '' : mrow('m:remember', '記進 TA 的記憶', '取個名字、寫一句話，TA 之後會想起這張圖', 'heart', '#CDB9F4', '#5B4A8A')) +
      mrow('m:mem', p.noMem ? '在回憶中出現' : '不在回憶中出現', p.noMem ? '目前被排除在自動回顧外' : '自動回顧不會再放這張', 'mem', '#8FD6C3', '#2F7A6A') +
      mrow('m:priv', p.priv ? '移出私密相冊' : '移到私密相冊', p.priv&&S.PR.cloudOwner?'若雲端已標為私密，同步時會再次隱藏':'', 'lock', '#8A93AA', '#3A4256') +
      (p.priv ? mrow('m:visibleCopy','另存一般副本','保留私密原件，不帶入備註或日記','photo','#CDB58A','#7A6030') : '') +
      (p.edited ? mrow('m:revert', '還原成原圖', '編輯過 ' + p.edited + ' 次，原圖一直保留著', 'recent', '#FF9AAE', '#8A3A4A') : '') +
      mrow('m:dl', '下載原圖', (p.name || '') + ' · ' + size(p.size || 0), 'down', '#6FB4FF', '#2D4F95') + '</div>');
    s.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a'); s.close();
      if (a === 'm:fx') { V.fxOpen = !V.fxOpen; vInfo(); }
      else if (a === 'm:album') pickAlbum('加入相冊').then(function (id) { if (id) DB.patch([p.id], function (x) { if (x.albums.indexOf(id) < 0) x.albums.push(id); }).then(function () { toast('已加入「' + albumOf(id).n + '」'); }).catch(saveError); });
      else if (a === 'm:widget') { if (window.AL) AL.widget('polaroid', [p.id]); }
      else if (a === 'm:wall') setWallpaper(p);
      else if (a === 'm:cover') pickAlbum('當哪本相冊的封面').then(function (id) { if (!id) return; var al = albumOf(id); al.cover = p.id; if (p.albums.indexOf(id) < 0) DB.patch([p.id], function (x) { x.albums.push(id); }).catch(saveError); DB.saveAlbums(S.A).then(function () { toast('已設為「' + al.n + '」的封面'); }).catch(saveError); });
      else if (a === 'm:remember') rememberPhoto(p);
      else if (a === 'm:mem') { DB.put({...p,noMem:!p.noMem}).then(function () { toast(p.noMem ? '不會再出現在回憶裡' : '會出現在回憶裡'); }).catch(saveError); }
      else if(a==='m:visibleCopy'){
        (async()=>{
          const copy=DB.prepareVisibleCopy(p);
          if(!await confirmBox('另存到一般相簿？',
            '只複製目前的圖檔或影片。檔案可能含拍攝資訊。副本無須密碼即可查看，開啟一般備份時也會同步到雲端。私密原件不變。','另存副本'))return;
          await copy();
          toast('已另存一般副本，原件仍保留在私密相冊');
        })().catch(saveError);
      }
      else if(a==='m:priv'){
        const verify=DB.permission([p.id]),wasPrivate=!!p.priv;
        const move=async()=>{
          try{
            if(wasPrivate&&!await confirmBox('移出私密相冊？',
              '照片及備註將無須密碼即可查看，開啟一般備份時會同步。若雲端仍標為私密，下一次同步會再次隱藏。','移出'))return;
            await verify();
            await DB.patch(p.id,row=>{row.priv=!wasPrivate;});
            toast(wasPrivate?'已移出私密相冊':'已移到私密相冊');
            if(!wasPrivate&&V&&cur()?.id===p.id){
              V.ids.splice(V.i,1);
              if(!V.ids.length)closeViewer();
              else{V.i=Math.min(V.i,V.ids.length-1);vSlides();vInfo();}
            }
          }catch(e){saveError(e);}
        };
        DB.hasLock().then(has=>{
          if(!has&&!wasPrivate){toast('先設定私密相冊的密碼');pinPad('set',move);}
          else return move();
        }).catch(saveError);
      }
      else if (a === 'm:revert') confirmBox('還原成原圖？', '編輯後的版本會被拿掉。', '還原').then(function (ok) { if (ok) DB.revert(p.id).then(function () { if (V) vSlides(); toast('已還原成原圖'); }).catch(saveError); });
      else if (a === 'm:dl') DB.blob('o:' + p.id).then(function (b2) { download(b2, p.name || ('warmth-' + ymd(p.at) + '.' + ((p.type || 'image/jpeg').split('/')[1] || 'jpg'))); });
    });
  }
  // 記進 TA 的記憶：存一份縮過的副本給記憶用，相簿原圖不動。私密照片先問清楚
  var imgMemory = null;
  function loadImageMemory() {
    if (window.WarmthImageMemory) return Promise.resolve(window.WarmthImageMemory);
    return imgMemory = imgMemory || new Promise(function (ok, no) {
      var s = document.createElement('script'); s.src = 'image-memory.js';
      s.onload = function () { window.WarmthImageMemory ? ok(window.WarmthImageMemory) : no(new Error('沒有載入成功，再試一次')); };
      s.onerror = function () { imgMemory = null; s.remove(); no(new Error('沒有載入成功，再試一次')); };
      document.head.appendChild(s);
    });
  }
  async function rememberPhoto(p) {
    try {
      var verify = DB.permission([p.id]);
      if (p.priv && !await confirmBox('把私密照片記進記憶？', '會另存一份給記憶用，在記憶館不用密碼就看得到，開啟備份時也會一起備份。私密原件不變。', '記進去')) return;
      var IM = await loadImageMemory();
      await verify();
      var b = await DB.fullBlob(p.id);
      await verify();
      var m = await IM.open({ blob: b, name: p.note && Array.from(p.note).length <= 24 ? p.note : '', content: p.note || '', characterId: p.chars.length ? p.chars[0].id : '', mount: $('#al-layer'), verify: verify });
      if (m) toast(m.characterName + ' 記住這張了');
    } catch (e) { toast(e && e.message ? e.message : '沒有記成功，再試一次'); }
  }
  function infoSheet(p) {
    var albs = p.albums.map(albumOf).filter(Boolean).map(function (a) { return a.n; });
    var SRC = { import: '從裝置加入', camera: '餘溫相機', chat: '聊天圖片', clock: '時鐘懷錶', edit: '編輯後另存', collage: '拼圖', assistant: 'AI 助手' };
    var cs = p.chars;
    var s = sheet('<h3>資訊</h3><div style="margin-top:8px">' +
      kv('拍攝時間', ymdZh(p.at) + ' ' + hm(p.at)) + kv('加入時間', ymdZh(p.added)) + kv('地點', p.place || '—') + kv('一起出現', cs.length ? cs.map(function (c) { return c.name; }).join('、') : '只有你') +
      kv('分類', p.kind.map(function (k) { return KN[k] || k; }).join('、') || '—') + kv('相冊', albs.join('、') || '—') + kv('來源', (SRC[p.src] || p.src) + (p.ai ? ' · AI 生成' : '')) +
      kv('檔案', (p.name || '—') + (p.w ? ' · ' + p.w + '×' + p.h : '') + ' · ' + size(p.size || 0) + ' · ' + String(p.type || '').replace(/^\w+\//, '').toUpperCase()) +
      kv('版本', p.edited ? '編輯過（原圖保留）' : '原圖') + '</div>' +
      '<div class="acts" style="margin-top:14px"><button class="pill" data-i="edit">' + ic('edit') + '改資料</button>' + (cs.length ? '<button class="pill" data-i="ask">' + ic('chat') + '請 ' + esc(cs[0].name) + ' 留言</button><button class="pill" data-i="talk">和 TA 聊這張</button>' : '') + '<button class="pill" data-i="diary">' + ic('book') + (p.diary ? '看日記' : '寫日記') + '</button></div>' +
      '<div class="h2" style="margin-top:18px"><b>照片留言</b><small class="num">' + p.comments.length + '</small></div><div class="cmts">' +
      (p.comments.length ? p.comments.map(function (c) { var ch = c.who && c.who !== 'me' ? (allChars().find(function (x) { return x.id === c.who; }) || { name: c.name || 'TA', id: c.who }) : null, co = ch ? charColors(ch) : { bg: '#3B4D7A', ink: '#fff' }; return '<div class="cmt" style="--cbg:' + co.bg + ';--cink:' + co.ink + '"><span class="av">' + esc(ch ? lastCh(ch.name) : '我') + '</span><p><small>' + esc(ch ? ch.name : '我') + ' · ' + md(c.at) + '</small>' + esc(c.text) + '</p></div>'; }).join('') : '<p class="muted" style="font-size:12.5px;margin:0">還沒有留言</p>') +
      '</div><div class="ai-in"><input class="inp" id="cm-in" maxlength="200" placeholder="留一句話…" enterkeyhint="send"><button class="pill pri" data-i="cm">留言</button></div>', { focus: false });
    function addCm() { var v = $('#cm-in', s.el).value.trim(); if (!v) return; DB.put({...p,comments:p.comments.concat({who:'me',text:v,at:Date.now()})}).then(function () { s.close(); infoSheet(p); }).catch(saveError); }
    $('#cm-in', s.el).addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); addCm(); } });
    s.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-i]'); if (!b) return;
      var a = b.getAttribute('data-i');
      if (a === 'cm') addCm();
      else if (a === 'edit') { s.close(); editDetails(p); }
      else if (a === 'diary') { s.close(); diarySheet(p); }
      else if (a === 'ask') { b.disabled = true; b.textContent = '等 TA 回…'; askChar(p, cs[0]).then(function () { s.close(); infoSheet(p); }, function (er) { b.disabled = false; b.textContent = '再試一次'; toast(er && er.message ? er.message : 'TA 現在沒辦法回'); }); }
      else if (a === 'talk') { s.close(); sendToChat([p.id], cs[0].id); }
    });
  }
  function kv(k, v) { return '<div class="kv"><span>' + esc(k) + '</span><b>' + esc(v) + '</b></div>'; }
  function diarySheet(p) {
    var s = sheet('<h3>照片日記</h3><p class="lead">' + md(p.at) + ' ' + hm(p.at) + '</p><label class="fld"><span class="sr">日記</span><textarea class="inp" rows="7" maxlength="2000" style="font-family:var(--hand);font-size:16px" placeholder="這張照片背後的故事…">' + esc(p.diary || '') + '</textarea></label><div class="btns"><button class="pill" data-x="0">取消</button><button class="pill pri" data-x="1">存起來</button></div>');
    s.el.addEventListener('click', function (e) { var b = e.target.closest('[data-x]'); if (!b) return; if (b.getAttribute('data-x') === '1') { DB.put({...p,diary:$('textarea',s.el).value.trim()}).then(function () { toast('日記存好了'); if (V) vInfo(); }).catch(saveError); } s.close(); });
  }
  function editDetails(p, ids) {
    ids = ids || [p.id];
    var kinds = p.kind.slice(), chars = p.chars.map(function (c) { return c.id; }), cs = allChars(), ai = !!p.ai;
    var multi = ids.length > 1;
    var s = sheet('<h3>' + (multi ? '改 ' + ids.length + ' 張的資料' : '照片資料') + '</h3>' +
      (multi ? '' : '<label class="fld"><span>照片備註</span><textarea class="inp" id="ed-note" maxlength="300" rows="2" style="font-family:var(--hand);font-size:16px" placeholder="今天的雪下得很安靜。">' + esc(p.note) + '</textarea></label>') +
      '<label class="fld"><span>地點</span><input class="inp" id="ed-place" maxlength="40" value="' + esc(multi ? '' : p.place) + '" placeholder="' + (multi ? '不填就不改' : '例如：冬日咖啡廳') + '"></label>' +
      '<label class="fld"><span>標籤（空格分開）</span><input class="inp" id="ed-tags" maxlength="80" value="' + esc(multi ? '' : p.tags.join(' ')) + '" placeholder="' + (multi ? '加上這些標籤' : '冬天 下雪') + '"></label>' +
      (multi ? '' : '<label class="fld"><span>拍攝時間</span><input class="inp" id="ed-at" type="datetime-local" value="' + new Date(p.at - new Date(p.at).getTimezoneOffset() * 60000).toISOString().slice(0, 16) + '"></label>') +
      '<div class="fld"><span>分類</span><div class="chips" style="flex-wrap:wrap">' + KINDS.map(function (k) { return '<button class="pill' + (kinds.indexOf(k[0]) >= 0 ? ' on' : '') + '" data-kd="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div></div>' +
      (cs.length ? '<div class="fld"><span>和誰</span><div class="chips" style="flex-wrap:wrap">' + cs.map(function (c) { return '<button class="pill' + (chars.indexOf(c.id) >= 0 ? ' on' : '') + '" data-ch="' + esc(c.id) + '">' + esc(c.name) + '</button>'; }).join('') + '</div></div>' : '') +
      '<div class="sys gl" style="margin-top:14px"><div class="row"><span class="t"><b>AI 生成</b><small>標示生成來源，不和真實照片混淆</small></span><button class="sw" role="switch" aria-checked="' + ai + '" data-sw="ai" aria-label="AI 生成"></button></div></div>' +
      '<div class="btns"><button class="pill" data-x="0">取消</button><button class="pill pri" data-x="1">存起來</button></div>', { focus: false });
    s.el.addEventListener('click', function (e) {
      var k = e.target.closest('[data-kd]'), c = e.target.closest('[data-ch]'), sw = e.target.closest('[data-sw]'), x = e.target.closest('[data-x]');
      if (k) { var v = k.getAttribute('data-kd'), i = kinds.indexOf(v); if (i >= 0) kinds.splice(i, 1); else kinds.push(v); k.classList.toggle('on'); }
      if (c) { var v2 = c.getAttribute('data-ch'), j = chars.indexOf(v2); if (j >= 0) chars.splice(j, 1); else chars.push(v2); c.classList.toggle('on'); }
      if (sw) { ai = sw.getAttribute('aria-checked') !== 'true'; sw.setAttribute('aria-checked', ai); }
      if (!x) return;
      if (x.getAttribute('data-x') === '1') {
        var place = $('#ed-place', s.el).value.trim(), tags = $('#ed-tags', s.el).value.trim().split(/[\s,，、#]+/).filter(Boolean).slice(0, 12);
        var note = $('#ed-note', s.el), at = $('#ed-at', s.el);
        var chs = chars.map(function (id) { var ch = cs.find(function (q) { return q.id === id; }); return { id: id, name: ch ? ch.name : '' }; });
        DB.patch(ids, function (q) {
          if (!multi) { q.note = note.value.trim(); q.place = place; q.tags = tags; if (at && at.value) { var t = new Date(at.value).getTime(); if (t) q.at = t; } q.kind = kinds.slice(); q.chars = chs; q.ai = ai; }
          else { if (place) q.place = place; tags.forEach(function (t) { if (q.tags.indexOf(t) < 0) q.tags.push(t); }); kinds.forEach(function (k2) { if (q.kind.indexOf(k2) < 0) q.kind.push(k2); }); chs.forEach(function (ch) { if (!q.chars.some(function (z) { return z.id === ch.id; })) q.chars.push(ch); }); if (ai) q.ai = true; }
        }).then(function () { toast('存好了'); if (V) vInfo(); }).catch(saveError);
      }
      s.close();
    });
  }

  // ---------- 動態效果（看照片時疊一層粒子） ----------
  // WOS covers the whole app. The album also has two independently
  // visible surfaces inside a running frame. Only draw the visible one.
  var heroEffect = null, viewerEffect = null;
  const calmAlbum = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  function syncEffects() {
    heroEffect?.sync();
    viewerEffect?.sync();
  }
  function clearEffects() {
    heroEffect?.stop();
    heroEffect = null;
    fxStop();
  }
  function fxStop() {
    viewerEffect?.stop();
    viewerEffect = null;
  }
  function canvasEffect(cv, enabled, create) {
    const g = cv.getContext('2d');
    if (!g) return null;
    let frame = null, previous = null, dirty = true, stopped = false;
    let draw = null, width = 0, height = 0, scale = 0;
    const IO = window.IntersectionObserver, RO = window.ResizeObserver;
    let intersects = !IO;
    const io = IO && new IO(entries => {
      const entry = entries[entries.length - 1];
      if (!entry || stopped) return;
      intersects = entry.isIntersecting && entry.intersectionRatio > 0;
      sync();
    }, {threshold: [0, 0.001]});
    const ro = RO && new RO(resize);
    function canDraw() {
      return !stopped && albumVisible && !document.hidden && !privacyGate && !albumRetired &&
        intersects && !calmAlbum?.matches && enabled();
    }
    function pause() {
      if (frame !== null) cancelAnimationFrame(frame);
      frame = previous = null;
    }
    function sync() {
      if (stopped) return;
      if (!cv.isConnected || albumRetired) return stop();
      if (!canDraw()) {
        pause();
        // Drop the backing store on a hidden page, retaining the selection.
        if ((!albumVisible || privacyGate || calmAlbum?.matches) && draw) release();
        return;
      }
      if (frame === null) frame = requestAnimationFrame(tick);
    }
    function resize() { dirty = true; sync(); }
    function release() {
      draw = null;
      dirty = true;
      cv.width = cv.height = 1;
    }
    function stop() {
      if (stopped) return;
      stopped = true;
      pause();
      io?.disconnect();
      ro?.disconnect();
      window.removeEventListener('resize', resize);
      if (calmAlbum?.removeEventListener) calmAlbum.removeEventListener('change', sync);
      else calmAlbum?.removeListener?.(sync);
      release();
    }
    function tick(at) {
      frame = null;
      if (!cv.isConnected || !canDraw()) return sync();
      // Read layout only after a resize. Particle velocity uses elapsed
      // time, with a short cap to avoid a jump on a stalled frame.
      if (dirty) {
        dirty = false;
        const w = cv.clientWidth, h = cv.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
        if (!w || !h) { dirty = true; return; }
        if (!draw || width !== w || height !== h || scale !== dpr) {
          width = w; height = h; scale = dpr;
          cv.width = Math.round(w * dpr);
          cv.height = Math.round(h * dpr);
          g.setTransform(dpr, 0, 0, dpr, 0, 0);
          draw = create(g, {width, height});
        }
      }
      const delta = previous === null ? 1000 / 60 : at - previous;
      const lite = document.documentElement.classList.contains('wk-lite');
      if (delta >= (lite ? 1000 / 30 : 1000 / 60) - 1 || previous === null) {
        previous = at;
        draw(Math.min(3, delta * 0.06));
      }
      sync();
    }
    if (calmAlbum?.addEventListener) calmAlbum.addEventListener('change', sync);
    else calmAlbum?.addListener?.(sync);
    window.addEventListener('resize', resize);
    io?.observe(cv);
    ro?.observe(cv);
    sync();
    return {sync, stop};
  }
  function fxRun(kind, cv) {
    fxStop();
    cv = cv || (V && $('.fx', V.el));
    if (!kind || !cv || !cv.isConnected || albumRetired) return;
    viewerEffect = canvasEffect(cv, () => true, (g, r) => {
      var N = kind === 'rain' ? 110 : kind === 'star' ? 60 : 70, ps = [];
      for (var i = 0; i < N; i++) ps.push({ x: Math.random() * r.width, y: Math.random() * r.height, s: Math.random() * 1 + .5, a: Math.random() * 6.28, v: Math.random() * .6 + .4 });
      return function draw(dt) {
        g.clearRect(0, 0, r.width, r.height);
        ps.forEach(function (p) {
          if (kind === 'snow') { p.y += p.v * 1.1 * dt; p.x += Math.sin(p.a += .01 * dt) * .4 * dt; g.fillStyle = 'rgba(255,255,255,' + (.5 + p.s * .3) + ')'; g.beginPath(); g.arc(p.x, p.y, p.s * 2, 0, 6.28); g.fill(); }
          else if (kind === 'sakura') { p.y += p.v * .9 * dt; p.x += (Math.sin(p.a += .015 * dt) * .9 + .3) * dt; g.save(); g.translate(p.x, p.y); g.rotate(p.a); g.fillStyle = 'rgba(255,183,205,.85)'; g.beginPath(); g.ellipse(0, 0, 5 * p.s, 3 * p.s, 0, 0, 6.28); g.fill(); g.restore(); }
          else if (kind === 'rain') { p.y += p.v * 9 * dt; p.x -= dt; g.strokeStyle = 'rgba(190,215,255,.45)'; g.lineWidth = 1; g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(p.x + 2, p.y - 12 * p.s); g.stroke(); }
          else { p.a += .03 * p.v * dt; var o = (Math.sin(p.a) + 1) / 2; g.fillStyle = 'rgba(255,240,200,' + o * .9 + ')'; g.save(); g.translate(p.x, p.y); g.rotate(.785); g.fillRect(-p.s * 1.4, -p.s * 1.4, p.s * 2.8, p.s * 2.8); g.restore(); g.fillStyle = 'rgba(255,240,200,' + o * .4 + ')'; g.fillRect(p.x - 6 * p.s * o, p.y - .5, 12 * p.s * o, 1); g.fillRect(p.x - .5, p.y - 6 * p.s * o, 1, 12 * p.s * o); }
          if (p.y > r.height + 10) { p.y = -10; p.x = Math.random() * r.width; }
          if (p.x > r.width + 10) p.x = -10; if (p.x < -10) p.x = r.width + 10;
        });
      };
    });
  }

  // ============================================================
  // 分享、聊天、桌布
  // ============================================================
  function shareSheet(ids) {
    const verify=DB.permission(ids);
    var ps = ids.map(DB.byId).filter(Boolean), pv = ps.some(function (p) { return p.priv; });
    var s = sheet('<h3>分享 ' + (ps.length > 1 ? ps.length + ' 張' : '') + '</h3>' + (pv ? '<p class="lead" style="color:#FFC98A">裡面有私密照片，分享出去之前請再確認。</p>' : '') + '<div class="sys gl" style="margin-top:10px">' +
      mrow('sh:chat', '傳給 TA', '照片會出現在你們的聊天裡，TA 看得到照片時會回你', 'chat', '#62B6F0', '#2D5F95') +
      (ps.length <= 9 ? mrow('sh:moments', '發到 ANGEL.NET 動態', '交給朋友圈的發文框，可以寫字、選誰看得到', 'spark', '#F2A7B8', '#8A3A5A') : '') +
      mrow('sh:sys', '分享到其他 App／下載', '用裝置的分享選單', 'down', '#6FB4FF', '#3B5BB8') +
      (ps.length === 1 ? mrow('sh:wall', '設為主畫面桌布', '', 'wall', '#7FA8E0', '#34507F') + mrow('sh:widget', '設為桌面拍立得', '', 'pol', '#E9D9B8', '#8A7A5A') : '') + '</div>');
    s.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-a]'); if (!b) return;
      var a = b.getAttribute('data-a'); s.close();
      var go = function () {
        verify().then(function(){
        if (a === 'sh:chat') sendToChat(ids,null,verify);
        else if (a === 'sh:moments') toMoments(ids);
        else if (a === 'sh:sys') sysShare(ids);
        else if (a === 'sh:wall') setWallpaper(ps[0]);
        else if (a === 'sh:widget' && window.AL) AL.widget('polaroid', ids);
        }).catch(saveError);
      };
      if (pv && a !== 'sh:wall' && a !== 'sh:widget') confirmBox('分享私密照片？', '私密相冊裡的照片會離開這台裝置的保護。', '仍要分享').then(function (ok) { if (ok) go(); }); else go();
    });
  }
  function shrinkData(b, max, q) {
    return DB.loadImg(b).then(function (o) {
      var im = o.im, k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1)), c = document.createElement('canvas');
      c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(o.u);
      return { url: c.toDataURL('image/jpeg', q || .84), cv: c };
    });
  }
  function upload(b,verify,max) {
    return shrinkData(b, max || 2000, .88).then(function (r) { return DB.canvasBlob(r.cv, 'image/jpeg', .88); }).then(async function (jb) {
      await verify();
      var FD = FormData; try { if (window.top && window.top.FormData) FD = window.top.FormData; } catch (e) { FD = FormData; }
      var fd = new FD(); fd.append('file', jb, 'album-' + Date.now() + '.jpg');
      return hostFetch('/api/upload', { method: 'POST', body: fd }).then(function (r) { return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '照片沒有傳上去'); return d.url; }); });
    });
  }
  // 聊天傳照片、影片的共用工具（取影片畫面、把本體留在這台裝置）
  function picsLib() {
    if (window.WarmthChatPics) return Promise.resolve(window.WarmthChatPics);
    return new Promise(function (res, rej) {
      var sc = document.createElement('script'); sc.src = 'chat-pics.js';
      sc.onload = function () { window.WarmthChatPics ? res(window.WarmthChatPics) : rej(new Error('還沒載入好，再試一次')); };
      sc.onerror = function () { sc.remove(); rej(new Error('網路不穩，傳照片的工具沒載到，再試一次')); };
      document.head.appendChild(sc);
    });
  }
  async function sendToChat(ids,charId,verify){
    if(!verify){
      verify=DB.permission(ids);
      if(ids.some(id=>DB.byId(id)?.priv)&&!await confirmBox('傳送私密照片？','聊天內容可能備份到雲端或傳給目前的模型。','同意傳送'))return;
    }
    try{await verify();}catch(e){saveError(e);return;}
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才能傳給 TA'); return; }
    const done = Object.create(null), made = new Map();   // done：每段聊天已經傳了幾個，中途失敗再按一次只補還沒傳的；made：上傳好的那一批，重按時用同一份和同一個編號，已經送到的不會再多一批
    var s = sheet('<h3>傳給誰</h3><p class="lead">' + ids.length + ' 個會傳進聊天' + (ids.length > 9 ? '，每 9 個一批' : ids.length > 1 ? '，疊成一疊，TA 看完整批再回你' : '') + '。' + (ids.some(function (id) { return (DB.byId(id) || {}).video; }) ? '影片只取幾格畫面給 TA，本體留在這台裝置。' : '') + '</p><label class="fld"><span class="sr">想說的話</span><input class="inp" id="sc-say" maxlength="300" placeholder="想說的話（可以不填）" enterkeyhint="done"></label><label class="fld" style="display:flex;align-items:center;gap:12px;min-height:44px;margin-top:10px"><span style="flex:1;font-size:14px;line-height:20px">一起帶上名字、時間、備註和當時的對話</span><input type="checkbox" id="sc-rec" style="width:22px;height:22px;flex:none"></label><div class="chips" id="sc-who" style="flex-wrap:wrap;margin-top:14px"><span class="muted" style="font-size:13px">讀取聊天…</span></div>', { focus: false });
    Promise.all([W.api('/api/conversations'), W.api('/api/characters').catch(function () { return []; })]).then(function (rs) {
      var conv = (rs[0] || []).filter(function (c) { return c && c.type === 'direct' && c.members && c.members.length; }), chs = {};
      (rs[1] || []).forEach(function (c) { if (c && c.id) chs[c.id] = c; });
      var box = $('#sc-who', s.el); if (!box) return;
      if (charId) conv.sort(function (a, b) { return (b.members[0] === charId) - (a.members[0] === charId); });
      box.innerHTML = conv.length ? conv.map(function (c) { var ch = chs[c.members[0]] || {}, nm = c.settings && c.settings.branchOf ? (ch.name || '角色') + ' · ' + c.title : c.title || ch.name || '角色'; return '<button class="pill' + (c.members[0] === charId ? ' on' : '') + '" data-c="' + esc(c.id) + '" data-n="' + esc(nm) + '" data-ch="' + esc(c.members[0]) + '">' + esc(nm) + '</button>'; }).join('') : '<span class="muted" style="font-size:13px">還沒有可以聊天的角色</span>';
    }, function (e) { var box = $('#sc-who', s.el); if (box) box.innerHTML = '<span style="color:#FFC98A;font-size:13px">' + esc(e && e.message ? e.message : '讀不到聊天') + '</span>'; });
    s.el.addEventListener('click', function (e) {
      var b = e.target.closest('[data-c]'); if (!b || b.disabled) return;
      b.disabled = true; b.textContent = '傳送中…';
      var cid = b.getAttribute('data-c'), who = b.getAttribute('data-ch'), nm = b.getAttribute('data-n'), say = $('#sc-say', s.el).value.trim(), rec = $('#sc-rec', s.el).checked, V = null, sent = done[cid] || 0;
      var batches = []; for (var k = sent; k < ids.length; k += 9) batches.push(ids.slice(k, k + 9));
      // 一批一個請求（最多 9 個），TA 看完整批只回一次；影片在這台裝置取畫面
      async function one(id, small, job) {
        await verify(id);
        const p = DB.byId(id), bl = await DB.fullBlob(id), o = {};
        if (!bl) throw new Error('「' + (p.name || md(p.at)) + '」的檔案不在這台裝置');
        if (!p.video) {
          o.url = await upload(bl, () => verify(id), small ? 1280 : 0);
        } else {
          const g = await V.grab(bl).catch(() => { throw new Error('有一段影片在這台裝置讀不出畫面，沒有傳出去'); });
          const us = job.frames.get(id) || [];
          job.frames.set(id, us);
          for (let n = us.length; n < g.frames.length; n++) us.push(await upload(g.frames[n], () => verify(id)));
          o.url = us[0];
          o.video = { dur: g.dur, w: g.w, h: g.h, frames: us, name: '', size: bl.size };
          await verify(id);
          try { o.video.key = await V.keep(bl, p.name); } catch (er) { toast('影片本體放不進這台裝置的空間，聊天裡不能重播；TA 還是看得到畫面'); }
        }
        return o;
      }
      async function describe(id) {
        await verify(id);
        const p = DB.byId(id), org = String(p.origin || '').replace(/^chat:/, '');
        const near = await W.api('/api/conversations/' + encodeURIComponent(cid) + '/photo-context?at=' + (+p.at || 0) + (/^\/uploads\//.test(org) ? '&image=' + encodeURIComponent(org) : '')).catch(() => null);
        const r = V.record(p, [nm], who);
        return { name: r.name, at: p.at, added: p.added, place: p.place || '', note: r.note, ctx: (near && near.lines || []).map(l => l.id) };
      }
      picsLib().then(function (lib) { V = lib; return batches.reduce(function (pr, ids9) {
        return pr.then(async function () {
          // A lost receipt and a changed metadata switch are still the same
          // operation. Keep confirmed uploads independent of optional details.
          const batch = cid + '|' + sent;
          let job = made.get(batch);
          if (!job) {
            job = { out: [], op: V.rid('a_'), frames: new Map(), records: [] };
            made.set(batch, job);
          }
          await verify(ids9);
          for (let n = job.out.length; n < ids9.length; n++) {
            job.out.push(await one(ids9[n], ids9.length > 4, job));
          }
          if (rec) {
            for (let n = job.records.length; n < ids9.length; n++) job.records.push(await describe(ids9[n]));
          }
          const images = rec ? job.out.map((item, n) => {
            const album = job.records[n], out = { ...item, album };
            if (item.video) out.video = { ...item.video, name: album.name || '' };
            return out;
          }) : job.out;
          await verify(ids9);
          await W.api('/api/conversations/' + encodeURIComponent(cid) + '/messages', { method: 'POST', body: { images, text: sent === 0 ? say : '', operationId: job.op } });
          made.delete(batch);
          done[cid] = sent += ids9.length;
        });
      }, Promise.resolve()); }).then(function () {
        s.close();
        toast('傳給「' + nm + '」了', { n: '去聊天', go: function () { window.WOS.conversationIntent.send(cid); W.go('Main'); } });
      }, function (er) { b.disabled = false; b.textContent = nm; toast((sent ? '已經傳了 ' + sent + ' 個，後面的沒傳出去：' : '') + (er && er.message ? er.message : '沒有傳出去，再試一次')); });
    });
  }
  function toMoments(ids) {
    const verify=DB.permission(ids);
    if (!(W && W.live)) { toast('從 WARMTH 主畫面打開相簿才能發動態'); return; }
    Promise.all(ids.slice(0, 9).map(function (id) { return DB.fullBlob(id).then(function (b) { return shrinkData(b, 1000, .84); }).then(function (r) { return r.url; }); })).then(async function (imgs) {
      try{await verify();}catch(e){saveError(e);return;}
      try { sessionStorage.setItem('warmth.moments.compose', JSON.stringify({ imgs: imgs, t: Date.now() })); } catch (e) { toast('照片太大，放不進動態'); return; }
      W.go('Moments');
    }, function () { toast('照片讀不出來'); });
  }
  function download(b, name) {
    if (!b) { toast('找不到這張照片'); return; }
    var a = document.createElement('a'), u = URL.createObjectURL(b);
    a.href = u; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 4000);
  }
  function fname(p, b) { var ext = ((b && b.type) || p.type || 'image/jpeg').split('/')[1].replace('jpeg', 'jpg').replace('quicktime', 'mov'); var base = String(p.name || '').replace(/\.[\w]+$/, '').replace(/[\\/:*?"<>|]/g, '').slice(0, 40); return (base || 'warmth-' + ymd(p.at)) + '-' + p.id.slice(-4) + '.' + ext; }
  function sysShare(ids) {
    const verify=DB.permission(ids);
    Promise.all(ids.map(function (id) { return DB.fullBlob(id).then(function (b) { var p = DB.byId(id); return b ? new File([b], fname(p, b), { type: b.type }) : null; }); })).then(async function(fs){
      await verify();
      if(fs.some(f=>!f))throw Error('有照片讀取失敗，未分享');
      if (navigator.canShare && navigator.share) { var ok = false; try { ok = navigator.canShare({ files: fs }); } catch (e) { ok = false; } if (ok) { navigator.share({ files: fs }).catch(function (e) { if(!e||e.name!=='AbortError')toast('裝置分享未完成'); }); return; } }
      if (fs.length > 3) { exportZip(ids); return; }
      fs.forEach(function (f) { download(f, f.name); }); toast('已交給瀏覽器下載');
    }).catch(saveError);
  }
  function fflate() {
    if (window.fflate) return Promise.resolve(window.fflate);
    return new Promise(function (res, rej) { var s = document.createElement('script'); s.src = '../vendor/fflate/fflate.umd.js'; s.onload = function () { res(window.fflate); }; s.onerror = function () { rej(new Error('打包工具載入失敗')); }; document.head.appendChild(s); });
  }
  async function exportZip(ids,name,approved=false) {
    const verify=DB.permission(ids);
    if(!approved&&ids.some(id=>DB.byId(id)?.priv)&&!await confirmBox('匯出私密照片？','檔案和備註將不再受相簿密碼保護。','匯出',true))return;
    try{await verify();}catch(e){saveError(e);return;}
    toast('打包中…');
    var files = {}, meta = [];
    fflate().then(function (ff) {
      return ids.reduce(function (pr, id) {
        return pr.then(function () {
          var p = DB.byId(id); if (!p) throw Error('照片已移除');
          return Promise.all([DB.blob('o:' + id), DB.blob('e:' + id)]).then(function (bs) {
            if(!bs[0]||p.edited&&!bs[1])throw Error('相簿資料不完整，未匯出');
            var jobs = [];
            if (bs[0]) jobs.push(bs[0].arrayBuffer().then(function (ab) { files['photos/' + fname(p, bs[0])] = [new Uint8Array(ab), { level: 0 }]; }));
            if (bs[1]) jobs.push(bs[1].arrayBuffer().then(function (ab) { files['edited/' + fname(p, bs[1])] = [new Uint8Array(ab), { level: 0 }]; }));
            meta.push(p);
            return Promise.all(jobs);
          });
        });
      }, Promise.resolve()).then(async function () {
        await verify();
        files['album.json'] = ff.strToU8(JSON.stringify({ v: 1, at: Date.now(), albums: S.A, photos: meta }, null, 1));
        var z = ff.zipSync(files);
        download(new Blob([z], { type: 'application/zip' }), name || ('warmth-album-' + ymd(Date.now()) + '.zip'));
        toast('匯出好了（' + meta.length + ' 張）');
      });
    }).catch(function (e) { toast(e && e.message ? e.message : '匯出失敗'); });
  }
  async function setWallpaper(p){
    if(!p)return;
    const verify=DB.permission([p.id]);
    if(p.priv&&!await confirmBox('使用私密照片當桌布？','這會另存一份主畫面可以顯示的圖片。','同意使用'))return;
    DB.fullBlob(p.id).then(function (b) { return shrinkData(b, 1600, .82); }).then(async function (r) {
      try{await verify();}catch(e){saveError(e);return;}
      try { localStorage.setItem('warmth.wallpaper', JSON.stringify({ v: 2, id: 'upload', bg: 'url("' + r.url + '") center / cover no-repeat', blur: 0, dim: 0, orb: false })); } catch (e) { toast('圖片太大，存不下這張桌布'); return; }
      if (p.kind.indexOf('wall') < 0) { DB.put({...p,kind:p.kind.concat('wall')}).catch(saveError); }
      toast('已設為主畫面桌布', W && W.home ? { n: '去看看', go: function () { W.home(); } } : null);
    }, function () { toast('這張照片讀不出來'); });
  }

  // ---------- 角色留言：把照片縮到 1024px 一起送給模型（/api/ai/design 的 image），模型不支援看圖時改照備註與標籤寫，並告訴使用者 ----------
  function imgB64(p, max) {
    if (p.video) return Promise.resolve(null);
    return (p.raw ? DB.blob('t:' + p.id) : DB.fullBlob(p.id)).then(function (b) { return b ? DB.loadImg(b) : null; }).then(function (o) {
      if (!o) return null;
      var im = o.im; setTimeout(function () { URL.revokeObjectURL(o.u); }, 0);
      var m = max || 1024, k = Math.min(1, m / Math.max(im.naturalWidth || im.width, im.naturalHeight || im.height));
      var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round((im.naturalWidth || im.width) * k)); cv.height = Math.max(1, Math.round((im.naturalHeight || im.height) * k));
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
      var d = cv.toDataURL('image/jpeg', 0.82); if (d.length > 2.8e6) d = cv.toDataURL('image/jpeg', 0.6);
      return { mime: 'image/jpeg', data: d.slice(d.indexOf(',') + 1) };
    }).catch(function () { return null; });
  }
  async function askChar(p, c) {
    if (!(W && W.live)) return Promise.reject(new Error('從 WARMTH 主畫面打開相簿才能請 TA 留言'));
    const verify=DB.permission([p.id]);
    var sawImg = false;
    if(p.priv&&!await confirmBox('請角色看私密照片？','會把圖片、備註與這張照片的日記送給目前的模型。','同意送出'))throw Error('已取消');
    await verify();
    return Promise.all([W.api('/api/characters/' + encodeURIComponent(c.id)).catch(function () { return { name: c.name }; }), imgB64(p)]).then(async function (rs) {
      var ch = rs[0] || {}, img = rs[1];
      var d = (ch && ch.data) || {}, prof = ['名字：' + (ch.name || c.name)];
      ['persona', 'personality', 'relation', 'occupation'].forEach(function (k) { if (d[k] && typeof d[k] === 'string') prof.push(k + '：' + d[k].slice(0, 200)); });
      var desc = [p.note && '備註：' + p.note, p.place && '地點：' + p.place, p.tags.length && '標籤：' + p.tags.join('、'), p.kind.length && '分類：' + p.kind.map(function (k) { return KN[k] || k; }).join('、'), '日期：' + ymdZh(p.at) + ' ' + hm(p.at), p.diary && '使用者的日記：' + p.diary.slice(0, 300)].filter(Boolean).join('\n');
      var sys = '你在扮演一個角色，替使用者相簿裡的一張照片留言。只寫一兩句話（40 字以內），用角色自己的口吻，像在相簿底下留言。' +
        (img ? '照片本身附在訊息裡，請看著照片說；如果你其實看不到圖片，就只依文字描述，不要假裝看到描述裡沒有的細節。' : '你看不到照片本身，只知道下面的文字描述；不要假裝看到描述裡沒有的細節。') +
        '不要加引號、不要加名字前綴。\n' + prof.join('\n');
      var body = { system: sys, prompt: desc || '一張沒有備註的照片', maxTokens: 160 };
      if (img) body.image = img;
      await verify();
      return W.api('/api/ai/design', { body: body }).then(function (r) { sawImg = !!img && !(r && r.noImage); return r; });
    }).then(async function (r) {
      var t = String((r && r.text) || '').replace(/\[\[[^\]]*\]\]/g, '').trim().replace(/^["「『]+|["」』]+$/g, '').trim();
      if (!t) throw new Error('TA 沒有回話');
      await verify();
      const entry={who:c.id,name:c.name,text:t.slice(0,200),at:Date.now(),saw:sawImg};
      return DB.put({...p,comments:p.comments.concat(entry)}).then(function () { if (!sawImg) toast('目前的模型看不到圖片，TA 是照備註和標籤留言的'); });
    });
  }

  // ============================================================
  // 10｜AI 相簿助手
  // ============================================================
  var AIX = ['幫我找出所有{c}的立繪。', '把這個月的遊戲截圖整理成一本相冊。', '將這些照片製作成復古膠片風格。', '幫我找出重複的照片。', '用這十張圖片製作一本電子旅行手帳。', '把這張照片設為桌面拍立得。', '整理所有尚未分類的圖片。'];
  var aiLog = [];
  function aiSheet(ctxIds) {
    var c0 = allChars()[0];
    var ex = AIX.map(function (t) { return t.replace('{c}', c0 ? c0.name : '小綠'); });
    var s = sheet('<h3>' + ic('spark').replace('class="ic"', 'class="ic" style="display:inline-block;vertical-align:-3px;margin-right:6px;stroke:var(--ice)"') + 'AI 相簿助手</h3><p class="lead">用一句話管理圖片。刪除、公開分享、匯出私密照片都會先問你。' + (ctxIds && ctxIds.length ? '<br>目前選了 <b class="num">' + ctxIds.length + '</b> 張。' : '') + '</p>' +
      '<div class="ai-log" id="ai-log">' + (aiLog.length ? aiLog.map(aiMsg).join('') : '<div class="ai-m bot">想整理什麼？可以直接點下面的例子。</div>') + '</div>' +
      '<div class="ai-in"><input class="inp" id="ai-q" maxlength="200" placeholder="例如：把上個月和宋知遠的照片做成一本相冊" enterkeyhint="send"><button class="pill pri" data-x="go">送出</button></div>' +
      '<div class="ai-ex">' + ex.map(function (t) { return '<button data-ex="' + esc(t) + '">' + esc(t) + '</button>'; }).join('') + '</div>', { focus: false });
    var log = $('#ai-log', s.el), q = $('#ai-q', s.el);
    log.scrollTop = 1e6;
    function say(role, t, acts) { var m = { role: role, t: t, acts: acts || null }; aiLog.push(m); if (aiLog.length > 30) aiLog.shift(); log.insertAdjacentHTML('beforeend', aiMsg(m)); log.scrollTop = 1e6; return m; }
    function go(text) {
      text = String(text || '').trim(); if (!text) return;
      q.value = ''; say('me', text);
      log.insertAdjacentHTML('beforeend', '<div class="ai-m bot wait" id="ai-wait"><i></i><i></i><i></i></div>'); log.scrollTop = 1e6;
      var done = function () { var w = $('#ai-wait', s.el); if (w) w.remove(); };
      aiSmart(text, ctxIds || []).then(function (r) { done(); say('bot', r.t, r.acts); if (r.after) r.after(s); }, function (e) { done(); say('bot', e && e.message ? e.message : '這句我還不會做。'); });
    }
    q.addEventListener('keydown', function (e) { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); go(q.value); } });
    s.el.addEventListener('click', function (e) {
      var ex2 = e.target.closest('[data-ex]'); if (ex2) { go(ex2.getAttribute('data-ex')); return; }
      if (e.target.closest('[data-x="go"]')) { go(q.value); return; }
      var ac = e.target.closest('[data-aia]'); if (ac) { var f = AIACT[ac.getAttribute('data-aia')]; ac.disabled = true; if (f) { delete AIACT[ac.getAttribute('data-aia')]; f(s); } }
    });
  }
  var AIACT = {}, aiSeq = 0;
  function aiMsg(m) { return '<div class="ai-m ' + m.role + '">' + esc(m.t).replace(/\n/g, '<br>') + (m.acts ? '<div class="acts">' + m.acts.map(function (a) { return '<button class="pill' + (a.pri ? ' pri' : '') + (a.dng ? ' dng' : '') + '" data-aia="' + a.id + '">' + esc(a.n) + '</button>'; }).join('') + '</div>' : '') + '</div>'; }
  function act(n, f, o) { var id = 'x' + (++aiSeq); AIACT[id] = f; return Object.assign({ id: id, n: n }, o || {}); }
  /** 把一句話拆成：要做什麼、哪些照片 */
  function aiParse(t) {
    var r = { kind: [], char: null, range: null, text: '', n: 0 };
    var cs = allChars().slice().sort(function (a, b) { return b.name.length - a.name.length; });
    for (var i = 0; i < cs.length; i++) if (t.indexOf(cs[i].name) >= 0) { r.char = cs[i]; break; }
    if (!r.char) { var m0 = /(?:所有|和|跟|與)?([一-龥A-Za-z]{1,6}?)的(?:立繪|照片|圖|表情|穿搭|日常)/.exec(t); if (m0 && !/這個|上個|本|今|去|所有|全部|重複|一本|遊戲|旅行/.test(m0[1])) r.ghost = m0[1]; }
    var ws = ['今天', '昨天', '這週', '本週', '上個月', '這個月', '本月', '去年', '今年'];
    for (var j = 0; j < ws.length; j++) if (t.indexOf(ws[j]) >= 0) { r.range = rangeOf(ws[j]); r.rangeN = ws[j]; break; }
    var dm = /(\d{4}[-/.年]\d{1,2}(?:[-/.月]\d{1,2})?|\d{1,2}月(?:\d{1,2}[日號])?)/.exec(t); if (!r.range && dm) { r.range = rangeOf(dm[1]); r.rangeN = dm[1]; }
    var KW = [['立繪', 'sprite'], ['表情', 'expr'], ['遊戲', 'game'], ['截圖', 'game'], ['旅行', 'travel'], ['旅遊', 'travel'], ['紀念', 'anniv'], ['生日', 'anniv'], ['穿搭', 'outfit'], ['服裝', 'outfit'], ['換裝', 'outfit'], ['繪畫', 'paint'], ['畫作', 'paint'], ['拍立得', 'polaroid'], ['CG', 'cg'], ['桌布', 'wall'], ['壁紙', 'wall'], ['聊天', 'chat'], ['AI', 'ai'], ['日常', 'daily']];
    KW.forEach(function (k) { if (t.indexOf(k[0]) >= 0 && r.kind.indexOf(k[1]) < 0 && !(k[1] === 'polaroid' && /設為|設成|放到/.test(t)) && !(k[1] === 'wall' && /設為|設成/.test(t))) r.kind.push(k[1]); });
    var nm = /(\d+|[一二兩三四五六七八九十]+)\s*張/.exec(t); if (nm) r.n = /\d/.test(nm[1]) ? +nm[1] : ({ 一: 1, 二: 2, 兩: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10 })[nm[1]] || 0;
    var pl = /在(.{1,10}?)(?:拍|的照片)/.exec(t); if (pl) r.place = pl[1];
    return r;
  }
  function aiFilter(r, base) {
    var l = base || photos();
    if (r.char) l = l.filter(function (p) { return p.chars.some(function (c) { return c.id === r.char.id; }); });
    if (r.range) l = l.filter(function (p) { return p.at >= r.range[0] && p.at < r.range[1]; });
    if (r.kind.length) l = l.filter(function (p) { return r.kind.some(function (k) { return k === 'daily' ? (!p.kind.length || p.kind.indexOf('daily') >= 0) : inKind(p, k); }); });
    if (r.place) l = l.filter(function (p) { return (p.place || '').indexOf(r.place) >= 0 || (p.note || '').indexOf(r.place) >= 0; });
    return l;
  }
  function describe(r) { return [r.rangeN, r.char && ('和' + r.char.name), r.kind.map(function (k) { return KN[k] || k; }).join('、'), r.place && ('在' + r.place)].filter(Boolean).join('、') || '全部'; }
  // AI 先讀懂（帶上相簿現況：角色、相冊、分類、今天日期），回一份 JSON；再照它組成一句標準指令交給下面的 aiRun 去做。
  // 連不上 AI、或 AI 回的看不懂時，才用裝置上的規則直接解讀。刪除／匯出私密照片照樣要按確認。
  var AI_OPS = ['find', 'album', 'book', 'travelbook', 'style', 'dups', 'unsorted', 'widget', 'wallpaper', 'delete', 'export', 'answer', 'unknown'];
  function aiSmart(t, sel) {
    if (!(W && W.live)) return aiRun(t, sel, true);
    var cs = allChars().map(function (c) { return c.name; }).slice(0, 30), as = S.A.filter(function (a) { return a.kind !== 'char'; }).map(function (a) { return a.n; }).slice(0, 30);
    var now = new Date(), all = photos();
    var ctx = '今天：' + ymdZh(now.getTime()) + '（星期' + WK[now.getDay()] + '）\n照片：' + all.length + ' 張；未分類 ' + all.filter(function (p) { return !p.kind.length && !p.albums.length && !p.chars.length; }).length + ' 張\n' +
      '角色：' + (cs.join('、') || '（沒有）') + '\n相冊：' + (as.join('、') || '（沒有）') + '\n' +
      '分類代號：' + Object.keys(KN).map(function (k) { return k + '=' + KN[k]; }).join('、') + '\n' +
      (sel.length ? '使用者目前選取了 ' + sel.length + ' 張照片。\n' : '') + (V ? '使用者正打開著一張照片。\n' : '');
    var sys = '你是「餘溫」相簿 App 的 AI 助手。讀懂使用者的一句話，只輸出一個 JSON 物件，不要任何其他文字。格式：\n' +
      '{"op":"' + AI_OPS.join('|') + '","target":"selected|current|filter","char":"角色名（只能用清單裡的，沒有就空字串）","kinds":["分類代號"],"range":"今天|昨天|這週|上個月|這個月|去年|今年|YYYY-MM|YYYY-MM-DD|空字串","place":"地點或空字串","n":數量或0,"style":"film|jp|retro|cool|dream|mono|空字串","widget":"polaroid|film|wall|空字串","name":"相冊名字或空字串","private":true或false,"reply":"給使用者的一句話"}\n' +
      'op 說明：find＝找照片；album＝整理成一本相冊；book＝做成電子書／紀念冊；travelbook＝旅行手帳；style＝套濾鏡風格；dups＝找重複；unsorted＝整理未分類；widget＝設為桌面小工具；wallpaper＝設為桌布；delete＝刪除；export＝匯出／備份；answer＝只是問問題（例如有幾張），把答案寫在 reply；unknown＝做不到（在 reply 說明能做什麼）。\n' +
      '「這些／選的」＝selected，「這張」＝current，其他＝filter。\n相簿現況：\n' + ctx;
    return W.api('/api/ai/design', { body: { system: sys, prompt: t, maxTokens: 300, fast: true, timeoutMs: 20000 } }).then(function (res) {
      var raw = String((res && res.text) || ''), m = /\{[\s\S]*\}/.exec(raw), j = null;
      try { j = m ? JSON.parse(m[0]) : null; } catch (e) { j = null; }
      if (!j || AI_OPS.indexOf(j.op) < 0) return aiRun(t, sel, true);
      if (j.op === 'answer') return { t: String(j.reply || '').slice(0, 300) || '嗯？' };
      if (j.op === 'unknown') return aiRun(t, sel, true).then(function (x) { return /還不會做/.test(x.t) && j.reply ? { t: String(j.reply).slice(0, 300) } : x; });
      var cmd = aiCompose(j);
      return aiRun(cmd, sel, true, j).then(function (x) { x.t = '（我理解成：' + cmd + '）\n' + x.t; return x; });
    }, function () { return aiRun(t, sel, true); });
  }
  function aiCompose(j) {
    var who = j.target === 'selected' ? '這些' : j.target === 'current' ? '這張' : '';
    var ch = j.char && allChars().some(function (c) { return c.name === j.char; }) ? '和' + j.char : '';
    var KW = { sprite: '立繪', expr: '表情', game: '遊戲截圖', travel: '旅行', anniv: '紀念', outfit: '穿搭', paint: '繪畫', polaroid: '拍立得', cg: 'CG', wall: '桌布', chat: '聊天', ai: 'AI', daily: '日常' };
    var ks = (Array.isArray(j.kinds) ? j.kinds : []).map(function (k) { return KW[k]; }).filter(Boolean).join('');
    var rg = String(j.range || ''), pl = j.place ? '在' + j.place + '拍的' : '', n = +j.n > 0 ? +j.n + '張' : '';
    var what = (who || (rg + ch + pl)) + (ks ? '的' + ks : '的') + '照片';
    var ST = { film: '復古膠片', jp: '日系', retro: '復古', cool: '冷調', dream: '夢幻', mono: '黑白' };
    switch (j.op) {
      case 'find': return '找出' + what;
      case 'album': return '把' + n + what + '整理成一本相冊';
      case 'book': return '把' + n + what + '做成一本電子書';
      case 'travelbook': return '用' + n + what + '製作一本電子旅行手帳';
      case 'style': return '把' + (who || what) + (who ? '照片' : '') + '做成' + (ST[j.style] || '復古膠片') + '風格';
      case 'dups': return '找出重複的照片';
      case 'unsorted': return '整理所有尚未分類的圖片';
      case 'widget': return '把' + (who || '這張') + '照片設為桌面' + ({ film: '膠片', wall: '照片牆' }[j.widget] || '拍立得');
      case 'wallpaper': return '把這張照片設為桌布';
      case 'delete': return '刪除' + what;
      case 'export': return '匯出' + (j.private ? '私密' : '') + what;
    }
    return '';
  }
  function aiRun(t, sel, noAI, j) {
    var r = aiParse(t), cur0 = V ? [V.ids[V.i]] : [];
    var target = sel.length ? sel : null;
    var useSel = /這些|這幾張|選的|選取/.test(t), useCur = /這張/.test(t);
    var pickIds = function () { if (useCur && cur0.length) return cur0; if ((useSel || /這.{0,2}張/.test(t)) && target) return target; return null; };
    // 重複
    if (/重複|相似|一樣的/.test(t)) {
      var gs = dupGroups(), n = gs.reduce(function (a, g) { return a + g.length - 1; }, 0);
      return Promise.resolve({ t: gs.length ? '找到 ' + gs.length + ' 組重複或相似的照片，共 ' + n + ' 張可以清掉。' : '沒有找到重複的照片。', acts: gs.length ? [act('打開重複照片', function (s) { s.close(); push('sys:dups'); }, { pri: true })] : null });
    }
    // 未分類
    if (/未分類|沒分類|尚未分類|整理所有/.test(t)) {
      var un = photos().filter(function (p) { return !p.kind.length && !p.albums.length && !p.chars.length; });
      if (!un.length) return Promise.resolve({ t: '所有照片都已經有分類或相冊了。' });
      var guess = autoSort(un);
      return Promise.resolve({ t: '有 ' + un.length + ' 張尚未分類。我照檔名、來源與拍攝時間猜了：\n' + guess.sum + '\n要套用嗎？（之後都能改）', acts: [act('套用分類', function () { DB.put(guess.apply()).then(function () { toast('整理好了'); }).catch(saveError); }, { pri: true }), act('先看看這些照片', function (s) { s.close(); push('sys:unsorted'); })] });
    }
    // 設為桌面
    if (/桌面|小工具|組件/.test(t) && /設|放/.test(t)) {
      var ids = pickIds() || (cur0.length ? cur0 : null);
      var w = /膠片|底片/.test(t) ? 'film' : /牆/.test(t) ? 'wall' : 'polaroid';
      if (!ids) return Promise.resolve({ t: '要放哪一張？先打開一張照片或選取照片，再跟我說一次。', acts: [act('挑一張', function (s) { s.close(); AL.widget(w); })] });
      return Promise.resolve({ t: '好，放成桌面' + (w === 'film' ? '膠片' : w === 'wall' ? '照片牆' : '拍立得') + '組件。', after: function (s) { s.close(); AL.widget(w, ids); } });
    }
    if (/桌布|壁紙/.test(t) && /設/.test(t)) {
      var one = pickIds() || cur0; if (!one || !one.length) return Promise.resolve({ t: '先打開想設成桌布的照片，再跟我說一次。' });
      return Promise.resolve({ t: '準備把這張照片設為桌布。', after: function () { setWallpaper(DB.byId(one[0])); } });
    }
    // 風格
    var styleW = [['復古膠片', 'film'], ['膠片', 'film'], ['底片', 'film'], ['日系', 'jp'], ['復古', 'retro'], ['冷調', 'cool'], ['夢幻', 'dream'], ['黑白', 'mono']];
    var sw = styleW.find(function (x) { return t.indexOf(x[0]) >= 0; });
    if (sw && /風格|濾鏡|製作成|做成|改成|變成/.test(t) && !/相冊|手帳|書/.test(t)) {
      var ids2 = pickIds() || (r.kind.length || r.char || r.range ? aiFilter(r).map(function (p) { return p.id; }) : null);
      if (!ids2 || !ids2.length) return Promise.resolve({ t: '要套在哪幾張？先選取照片（照片分頁右上角的勾勾），再打開我。' });
      return Promise.resolve({ t: '要把 ' + ids2.length + ' 張套上「' + sw[0] + '」嗎？原圖會保留，隨時能還原。', acts: [act('套用', function () { AL.batchFilter(ids2, sw[1]); }, { pri: true })] });
    }
    // 刪除
    if (/刪除|刪掉|清掉|丟掉/.test(t)) {
      var ids3 = pickIds() || (r.kind.length || r.char || r.range ? aiFilter(r).map(function (p) { return p.id; }) : null);
      if (!ids3 || !ids3.length) return Promise.resolve({ t: '沒有找到要刪的照片。' });
      return Promise.resolve({ t: '找到 ' + ids3.length + ' 張（' + describe(r) + '）。要刪除嗎？會先放在最近刪除 30 天。', acts: [act('刪除 ' + ids3.length + ' 張', function () { DB.trash(ids3).then(function () { toast('已移到最近刪除', { n: '復原', go: function () { DB.restore(ids3).catch(saveError); } }); }).catch(saveError); }, { dng: true }), act('先看看', function (s) { s.close(); showList('AI 找到的照片', ids3); })] });
    }
    // 匯出
    if (/匯出|導出|備份|打包/.test(t)) {
      var ids4 = pickIds() || aiFilter(r).map(function (p) { return p.id; });
      if (/私密/.test(t)) { if (!DB.isUnlocked()) return Promise.resolve({ t: '私密相冊還沒解鎖。先到「相冊 › 私密相冊」輸入密碼。' }); ids4 = S.P.filter(function (p) { return p.priv && !p.del; }).map(function (p) { return p.id; }); }
      if (!ids4.length) return Promise.resolve({ t: '沒有可以匯出的照片。' });
      var priv = ids4.some(function (id) { var p = DB.byId(id); return p && p.priv; });
      return Promise.resolve({ t: '要把 ' + ids4.length + ' 張打包成 zip 嗎？' + (priv ? '\n裡面有私密照片，匯出後就不受密碼保護。' : ''), acts: [act('匯出', function () { exportZip(ids4); }, { pri: true, dng: priv })] });
    }
    // 做成相冊／手帳／電子書
    if (/相冊|手帳|紀念冊|電子書|相簿本/.test(t) && /整理|做成|製作|建立|做一本|弄成|放進/.test(t)) {
      var ids5 = pickIds() || aiFilter(r).map(function (p) { return p.id; });
      if (r.n && ids5.length > r.n) ids5 = ids5.slice(0, r.n);
      if (!ids5.length) return Promise.resolve({ t: '沒有找到符合「' + describe(r) + '」的照片。' + (r.kind.length ? '\n可能是照片還沒分類到「' + r.kind.map(function (k) { return KN[k]; }).join('、') + '」，可以先說「整理所有尚未分類的圖片」。' : '') });
      var travel = /旅行|旅遊|手帳/.test(t), book = /手帳|電子書|紀念冊/.test(t);
      var nm2 = (j && j.name ? String(j.name).slice(0, 30) : '') || ((r.rangeN || '') + (r.char ? '和' + r.char.name : '') + (r.kind.length ? r.kind.map(function (k) { return KN[k].replace(/相冊$/, ''); }).join('') : '') + (travel && /手帳/.test(t) ? '旅行手帳' : '相冊'));
      return Promise.resolve({ t: '找到 ' + ids5.length + ' 張（' + describe(r) + '）。做成「' + nm2 + '」' + (book ? '電子書' : '相冊') + '？', acts: [act('建立', function (s) {
        DB.mkAlbum(nm2, { style: travel ? 'vintage' : r.kind.indexOf('game') >= 0 ? 'holo' : 'gallery' }).then(function (a) {
          return DB.patch(ids5, function (p) { if (p.albums.indexOf(a.id) < 0) p.albums.push(a.id); if (travel && p.kind.indexOf('travel') < 0) p.kind.push('travel'); }).then(function () { return a; });
        }).then(function (a) { s.close(); refresh(); if (book) AL.book({ album: a.id }); else push('album:' + a.id); }).catch(saveError);
      }, { pri: true })] });
    }
    // 找照片
    if (/找|搜|顯示|看|給我|哪些|列出/.test(t) || r.char || r.kind.length || r.range) {
      if (r.ghost && !r.char) return Promise.resolve({ t: '相簿裡沒有叫「' + r.ghost + '」的角色或標記。' });
      var l = aiFilter(r);
      if (!l.length) {
        var kw = t.replace(/幫我|請|找出|找|所有|全部|的|照片|圖片|圖|搜尋|顯示|給我看|。|！|\?|？/g, ' ').trim();
        if (kw) l = search(kw);
        if (!l.length) return Promise.resolve({ t: '沒有找到符合「' + describe(r) + '」的照片。' });
      }
      return Promise.resolve({ t: '找到 ' + l.length + ' 張（' + describe(r) + '）。', acts: [act('打開', function (s) { s.close(); showList('AI 找到的照片', l.map(function (p) { return p.id; })); }, { pri: true }), act('做成相冊', function (s) { prompt('相冊名字', describe(r) + '相冊').then(function (n) { if (!n) return; DB.mkAlbum(n).then(function (a) { return DB.patch(l.map(function (p) { return p.id; }), function (p) { p.albums.push(a.id); }).then(function () { s.close(); refresh(); push('album:' + a.id); }); }).catch(saveError); }); })] });
    }
    // 交給 AI 看懂（aiSmart 已經問過 AI 的就不再問）
    if (!noAI && W && W.live) {
      return W.api('/api/ai/design', { body: { system: '你是相簿助手的指令解析器。把使用者的話改寫成一句簡短的中文指令，只能是這幾種之一：「找出…的照片」「把…整理成一本相冊」「把這些照片做成…風格」「找出重複的照片」「整理所有尚未分類的圖片」「把這張照片設為桌面拍立得」「刪除…」「匯出…」。只輸出那一句，不要解釋。做不到就輸出「不會」。', prompt: t, maxTokens: 80 } }).then(function (res) {
        var t2 = String((res && res.text) || '').trim().split('\n')[0];
        if (!t2 || /不會/.test(t2) || t2 === t) return { t: '這句我還不會做。可以試試：找照片、整理成相冊、套風格、找重複、整理未分類、設為桌面拍立得。' };
        return aiRun(t2, sel).then(function (x) { x.t = '（我理解成：' + t2 + '）\n' + x.t; return x; });
      });
    }
    return Promise.resolve({ t: '這句我還不會做。可以試試：找照片、整理成相冊、套風格、找重複、整理未分類、設為桌面拍立得。' });
  }
  function autoSort(list) {
    var plan = list.map(function (p) {
      var k = [], n = (p.name || '').toLowerCase();
      if (/screenshot|截圖|螢幕|screen ?shot|img_\d+_\d+/.test(n) && p.w && p.h && Math.max(p.w, p.h) / Math.min(p.w, p.h) > 1.7) k.push('game');
      else if (/wallpaper|桌布|壁紙|bg/.test(n)) k.push('wall');
      else if (/paint|draw|畫|sketch/.test(n)) k.push('paint');
      else if (/cg|ev\d/.test(n)) k.push('cg');
      else if (p.ai) k.push('ai');
      else if (p.place) k.push('travel');
      else k.push('daily');
      return { p: p, k: k };
    });
    var cnt = {}; plan.forEach(function (x) { x.k.forEach(function (k) { cnt[k] = (cnt[k] || 0) + 1; }); });
    return { sum: Object.keys(cnt).map(function (k) { return '・' + (KN[k] || k) + ' ' + cnt[k] + ' 張'; }).join('\n'), apply: function () { return plan.map(function (x) { x.k.forEach(function (k) { if (x.p.kind.indexOf(k) < 0) x.p.kind.push(k); }); return x.p; }); } };
  }
  var LISTS = {};
  function showList(title, ids) { var k = 'l' + Date.now(); LISTS[k] = { t: title, ids: ids }; push('list:' + k); }
  PAGES.list = function (k) {
    var L = LISTS[k]; if (!L) return null;
    var l = L.ids.map(DB.byId).filter(function (p) { return p && !p.del; });
    return pageTop(selBtn(l.length)) + head(L.t, '', l.length) + '<div class="acts"><button class="pill" data-a="listAlbum" data-k="' + k + '">' + ic('album') + '做成相冊</button><button class="pill" data-a="listBook" data-k="' + k + '">' + ic('book') + '做成電子書</button></div>' + (l.length ? grid(l, 'list:' + k, 4) : emptyNote('沒有照片'));
  };

  // ============================================================
  // 動作（事件代理）
  // ============================================================
  var ACT = {
    home: function () { if (W && W.home) W.home(); else location.href = 'Home.dc.html'; },
    back: function () { pop(); },
    go: function (b) { var g = b.getAttribute('data-go'); if (g === 'sys:private' || g === 'smart:priv') { push('sys:private'); return; } push(g); },
    tab: function (b) { S.tab = b.getAttribute('data-t'); if (S.sel) endSel(); while (stack.length) { var pg = stack.pop(); detachGrids(pg.el); pg.el.remove(); } renderTabs(); },
    zoom: function (b) { S.zoom = b.getAttribute('data-z'); DB.setPrefs({ zoom: S.zoom }).catch(saveError); renderTab('photos'); },
    open: function (b) {
      var id = b.getAttribute('data-id'), ctx = b.getAttribute('data-ctx');
      if (S.sel) {
        if (!S.sel.root.contains(b) || !selectable(b)) { refresh(); return; }
        const on = !S.sel.ids.has(id);
        if (on) S.sel.ids.add(id); else S.sel.ids.delete(id);
        $$('[data-id="' + id + '"]', S.sel.root).forEach(t => t.classList.toggle('sel', on));
        selCount();
        vib(4);
        return;
      }
      var ids = windows.get(b.closest('.al-window'))?.ids || CTX[ctx] || [id]; openViewer(ids, ids.indexOf(id), b);
    },
    import: function (b) { importPick({ album: b.getAttribute('data-album') || '', kind: b.getAttribute('data-kind') || '', char: b.getAttribute('data-char') || '', priv: !!b.getAttribute('data-priv') }); },
    impCam: impCamera, impChat: impChat, impClock: impClock, autoTog: autoToggle,
    cloudToggle: async function(){
      try{
        if(!S.PR.cloud)return await syncAlbum(true);
        if(!await confirmBox('關閉雲端相簿？','停止這台裝置的同步與私密備份。雲端已儲存的版本和本機照片都會保留。','關閉同步'))return;
        await CL.disable();S.PR=await DB.prefs();cloudPaint();
      }catch(e){saveError(e);}
    },
    cloudHistory:backupSheet,
    cloudStop:function(){CL.stop();},
    cloudSync:function(){syncAlbum().catch(saveError);},
    cloudPriv:async function(){
      try{
        const on=!S.PR.cloudPriv;
        if(on&&(!DB.isUnlocked()||!await DB.hasLock())){
          toast('先到相冊解鎖私密相冊，再開啟私密備份');return;
        }
        if(on&&!await confirmBox('私密照片也備份到雲端？',
          '之後會自動備份私密圖片、備註和日記。雲端檔案受帳號權限保護，沒有端對端加密。關閉後會保留先前的備份。','同意備份'))return;
        await CL.privacy(on);S.PR=await DB.prefs();cloudPaint();
        if(on)await syncAlbum();else toast('已停止私密備份，先前的雲端版本仍保留');
      }catch(e){saveError(e);}
    },
    buySpace: function (b) { buySpace(b.getAttribute('data-sku')); },
    bioToggle: function () {
      DB.bioOn().then(function (on) {
        if (on) { confirmBox('關閉生物辨識？', '之後只能用密碼解鎖私密相冊。', '關閉').then(function (y) { if (y) DB.bioOff().then(function () { toast('已關閉'); bioRow(); }).catch(saveError); }); return; }
        DB.bioEnroll().then(function () { toast('已開啟生物辨識'); bioRow(); }, function (e) { toast(e && e.name === 'NotAllowedError' ? '沒有完成設定' : (e && e.message) || '這台裝置不能用'); });
      });
    },
    takePhoto: function (b) { takePhoto(b.getAttribute('data-id')); }, charPhotos: function (b) { impCharPhotos(b.getAttribute('data-id')); },
    search: function () { push('search:'); },
    qchip: function (b) { var pg = stack[stack.length - 1]; pg.opts.q = b.getAttribute('data-q'); renderPage(pg); },
    ai: function () { aiSheet(S.sel ? selIds() : null); },
    selmode: function () { if (S.sel) endSel(); else startSel(); },
    endSel: endSel,
    batch: function () { S.tab = 'photos'; renderTabs(); setTimeout(startSel, 60); },
    sAll: function () {
      if (!S.sel || privacyGate || !albumCurrent()) return;
      const r=S.sel.root;
      for(const [host,view] of windows) if(r.contains(host)) {
        for(const id of view.ids) {
          const p=DB.byId(id);
          if (allowedPhoto(p) && !!p.del===view.trash) S.sel.ids.add(id);
        }
      }
      for(const button of r.querySelectorAll('.th[data-id]')) if(selectable(button)) {
        S.sel.ids.add(button.dataset.id);
        button.classList.add('sel');
      }
      selCount();
    },
    sAdd: function () { var ids = selIds(); pickAlbum('加入相冊（複製，原本的相冊也保留）').then(function (id) { if (!id) return; DB.patch(ids, function (p) { if (p.albums.indexOf(id) < 0) p.albums.push(id); }).then(function () { toast(ids.length + ' 張加入「' + albumOf(id).n + '」'); endSel(); }).catch(saveError); }); },
    sMove: function () { var ids = selIds(), from = stack[stack.length - 1].key.split(':')[1]; pickAlbum('移到哪本相冊', from).then(function (id) { if (!id) return; DB.patch(ids, function (p) { p.albums = p.albums.filter(function (x) { return x !== from; }); if (p.albums.indexOf(id) < 0) p.albums.push(id); }).then(function () { toast(ids.length + ' 張移到「' + albumOf(id).n + '」'); endSel(); }).catch(saveError); }); },
    sFav: function () { var ids = selIds(), all = ids.every(function (id) { return DB.byId(id).fav; }); DB.patch(ids, function (p) { p.fav = !all; }).then(function () { toast(all ? '已取消收藏' : '已收藏 ' + ids.length + ' 張'); endSel(); }).catch(saveError); },
    sShare: function () { shareSheet(selIds()); },
    sExport: function () { var ids = selIds(), pv = ids.some(function (id) { return DB.byId(id).priv; }); (pv ? confirmBox('匯出私密照片？', '匯出後的檔案不受密碼保護。', '匯出', true) : Promise.resolve(true)).then(function (ok) { if (ok) { ids.length > 3 ? exportZip(ids,undefined,pv) : sysShare(ids); endSel(); } }); },
    sDel: function () { var ids = selIds(); confirmBox('刪除 ' + ids.length + ' 張？', '會先放在「最近刪除」30 天，之後才真的刪掉。', '刪除', true).then(function (ok) { if (!ok) return; DB.trash(ids).then(function () { endSel(); toast('已移到最近刪除', { n: '復原', go: function () { DB.restore(ids).catch(saveError); } }); }).catch(saveError); }); },
    sRestore: function () { var ids = selIds(); DB.restore(ids).then(function () { endSel(); toast('還原了 ' + ids.length + ' 張'); }).catch(saveError); },
    sDestroy: function () { var ids = selIds(); confirmBox('永久刪除 ' + ids.length + ' 張？', '刪除後就找不回來了。', '永久刪除', true).then(function (ok) { if (ok) DB.destroy(ids).then(function () { endSel(); toast('已永久刪除'); }).catch(saveError); }); },
    emptyTrash: function () { var ids = S.P.filter(function (p) { return p.del; }).map(function (p) { return p.id; }); confirmBox('清除最近刪除？', ids.length + ' 張照片會永久刪除，找不回來。', '全部清除', true).then(function (ok) { if (ok) DB.destroy(ids).then(function () { toast('清除了 ' + ids.length + ' 張'); }).catch(saveError); }); },
    restoreAll: function () { var ids = S.P.filter(function (p) { return p.del; }).map(function (p) { return p.id; }); DB.restore(ids).then(function () { toast('還原了 ' + ids.length + ' 張'); }).catch(saveError); },
    clearViewed: function () { DB.patch(S.P.filter(function (p) { return p.viewed; }).map(function (p) { return p.id; }), function (p) { delete p.viewed; }).then(function () { toast('瀏覽紀錄清除了'); }).catch(saveError); },
    dupClean: function () { var ids = []; dupGroups().forEach(function (g) { g.sort(function (a, b) { return (b.fav + b.stars + (b.edited ? 1 : 0)) - (a.fav + a.stars + (a.edited ? 1 : 0)) || a.added - b.added; }); g.slice(1).forEach(function (p) { ids.push(p.id); }); }); confirmBox('移除重複照片？', '每組留下收藏過、星等高或最早加入的那張，其他 ' + ids.length + ' 張移到最近刪除。', '移除', true).then(function (ok) { if (ok) DB.trash(ids).then(function () { toast('移到最近刪除了', { n: '復原', go: function () { DB.restore(ids).catch(saveError); } }); }).catch(saveError); }); },
    favStar: function (b) { S.favStar = +b.getAttribute('data-n'); renderPage(stack[stack.length - 1]); },
    csec: function (b) { var pg = stack[stack.length - 1]; pg.opts.sec = b.getAttribute('data-sec'); renderPage(pg); },
    unlock: function () { pinPad(); },
    relock: function () { showPublicAlbum(); toast('已上鎖'); },
    changePin: function () { pinPad('set'); },
    newAlbum: function (b) { var parent = b.getAttribute('data-parent') || ''; prompt(parent ? '子相冊的名字' : '新相冊的名字', '', parent ? '例如：第一天' : '例如：冬日散步').then(function (n) { if (!n) return; DB.mkAlbum(n, { parent: parent }).then(function (a) { toast('建立了「' + a.n + '」'); push('album:' + a.id); }).catch(saveError); }); },
    addTo: function (b) { var id = b.getAttribute('data-id'), have0 = albumPhotos(id).map(function (p) { return p.id; }); pickPhotos('放進「' + albumOf(id).n + '」', { list: photos().filter(function (p) { return have0.indexOf(p.id) < 0; }), video: true }).then(function (ids) { if (ids) DB.patch(ids, function (p) { p.albums.push(id); }).then(function () { toast('放進 ' + ids.length + ' 張'); }).catch(saveError); }); },
    albMore: function (b) {
      var id = b.getAttribute('data-id'), a = albumOf(id);
      var s = sheet('<h3>' + esc(a.n) + '</h3><div class="sys gl" style="margin-top:10px">' + mrow('am:rename', '重新命名', '', 'edit', '#6FB4FF', '#3B5BB8') + mrow('am:cover', '更換封面', '', 'photo', '#CDB58A', '#7A6030') + mrow('am:style', '相冊主題', STN[a.style] ? STN[a.style][1] : '極簡藝廊', 'theme', '#B58CF5', '#5B3FA8') + mrow('am:sub', '新增子相冊', '', 'folder', '#8FD6C3', '#2F7A6A') + mrow('am:export', '匯出這本相冊', '', 'down', '#6FB4FF', '#2D4F95') + mrow('am:del', '刪除相冊', '照片不會被刪，只是不在這本裡', 'trash', '#FF9AAE', '#8A3A4A') + '</div>');
      s.el.addEventListener('click', function (e) {
        var r = e.target.closest('[data-a]'); if (!r) return; var k = r.getAttribute('data-a'); s.close();
        if (k === 'am:rename') prompt('相冊名字', a.n).then(function (n) { if (n) { a.n = n.slice(0, 30); DB.saveAlbums(S.A).catch(saveError); } });
        else if (k === 'am:cover') pickPhotos('選一張當封面', { list: albumPhotos(id, true).length ? albumPhotos(id, true) : photos(), max: 1 }).then(function (ids) { if (ids) { a.cover = ids[0]; DB.saveAlbums(S.A).then(function () { toast('封面換好了'); }).catch(saveError); } });
        else if (k === 'am:style') styleSheet(id);
        else if (k === 'am:sub') ACT.newAlbum({ getAttribute: function (x) { return x === 'data-parent' ? id : null; } });
        else if (k === 'am:export') exportZip(albumPhotos(id, true).map(function (p) { return p.id; }), a.n + '.zip');
        else if (k === 'am:del') confirmBox('刪除「' + a.n + '」？', '照片還會留在相簿裡。' + (S.A.some(function (x) { return x.parent === id; }) ? '裡面的子相冊會往上移一層。' : ''), '刪除相冊', true).then(function (ok) {
          if (!ok) return;
          S.A.forEach(function (x) { if (x.parent === id) x.parent = a.parent || ''; });
          S.A = S.A.filter(function (x) { return x.id !== id; });
          DB.saveAlbums(S.A).then(function () { DB.patch(S.P.filter(function (p) { return p.albums.indexOf(id) >= 0; }).map(function (p) { return p.id; }), function (p) { p.albums = p.albums.filter(function (x) { return x !== id; }); }).catch(saveError); pop(); toast('相冊刪除了'); }).catch(saveError);
        });
      });
    },
    albStyle: function (b) { styleSheet(b.getAttribute('data-id')); },
    stylePick: function (b) {
      var st = b.getAttribute('data-st'), l = S.A.filter(function (a) { return a.kind !== 'char'; });
      if (!l.length) { prompt('新相冊的名字', STN[st][1], '', '用「' + STN[st][1] + '」做一本新相冊').then(function (n) { if (n) DB.mkAlbum(n, { style: st }).then(function (a) { push('album:' + a.id); }).catch(saveError); }); return; }
      pickAlbum('把「' + STN[st][1] + '」套在哪本相冊').then(function (id) { if (!id) return; albumOf(id).style = st; DB.saveAlbums(S.A).then(function () { push('album:' + id); }).catch(saveError); });
    },
    book: function (b) { var id = b.getAttribute('data-id'), ch = b.getAttribute('data-char'); if (ch) AL.book({ ids: charPhotos(ch).slice().reverse().map(function (p) { return p.id; }), title: (charOf(ch) || {}).name + '的相冊', style: 'polaroid', key: 'char:' + ch }); else AL.book({ album: id }); },
    bookPick: function () {
      var l = S.A.filter(function (a) { return a.kind !== 'char' && albumPhotos(a.id, true).length; });
      if (!l.length) { pickPhotos('挑照片做成電子書', { lead: '還沒有相冊，直接挑照片也可以。' }).then(function (ids) { if (ids) AL.book({ ids: ids, title: '我的紀念冊' }); }); return; }
      pickAlbum('哪本相冊做成電子書').then(function (id) { if (id) AL.book({ album: id }); });
    },
    widget: function (b) { AL.widget(b.getAttribute('data-w')); },
    collage: function (b) { AL.collage(b.getAttribute('data-m')); },
    playHero: function () { var now = new Date(), l = photos().filter(function (p) { var d = new Date(p.at); return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth() && !p.noMem; }); if (!l.length) l = photos().filter(function (p) { return !p.noMem; }); play(l.slice().reverse(), MZH[now.getMonth()] + '月的' + season(now.getMonth()) + '記憶', 'Featured'); },
    playMem: function (b) { var c = MEMS[b.getAttribute('data-k')]; if (c) play(c.l.slice().sort(function (x, y) { return x.at - y.at; }), c.t); },
    playDay: function (b) { var d = b.getAttribute('data-d'); play(photos().filter(function (p) { return ymd(p.at) === d; }).reverse(), ((S.PR.days || {})[d] || {}).t || ymdZh(d + 'T12:00:00'), d.replace(/-/g, '.')); },
    playChar: function (b) { var c = charOf(b.getAttribute('data-id')) || {}; play(charPhotos(b.getAttribute('data-id')).slice().reverse(), '和' + (c.name || 'TA') + '的回憶', 'Together'); },
    dayEdit: function (b) {
      var d = b.getAttribute('data-d'), days = Object.assign({}, S.PR.days || {}), info = days[d] || {};
      var s = sheet('<h3>' + ymdZh(d + 'T12:00:00') + '</h3><label class="fld"><span>這一天的標題</span><input class="inp" id="dy-t" maxlength="24" value="' + esc(info.t || '') + '" placeholder="例如：冬日散步"></label><label class="fld"><span>日記</span><textarea class="inp" id="dy-d" rows="6" maxlength="2000" style="font-family:var(--hand);font-size:16px">' + esc(info.diary || '') + '</textarea></label><div class="btns"><button class="pill" data-x="0">取消</button><button class="pill pri" data-x="1">存起來</button></div>');
      s.el.addEventListener('click', function (e) { var x = e.target.closest('[data-x]'); if (!x) return; if (x.getAttribute('data-x') === '1') { days[d] = { t: $('#dy-t', s.el).value.trim(), diary: $('#dy-d', s.el).value.trim() }; DB.setPrefs({ days: days }).catch(saveError); } s.close(); });
    },
    togAutoMem: function () { DB.setPrefs({ autoMem: S.PR.autoMem === false }).catch(saveError); },
    togHero: function () { DB.setPrefs({ hero: S.PR.hero === false }).catch(saveError); },
    exportAll: function () { var ids = S.P.filter(function (p) { return !p.del && (!p.priv || DB.isUnlocked()); }).map(function (p) { return p.id; }); if (!ids.length) { toast('還沒有照片'); return; } confirmBox('匯出全部照片？', ids.length + ' 張打包成一個 zip。' + (S.P.some(function (p) { return p.priv && !p.del; }) && !DB.isUnlocked() ? '私密相冊沒解鎖，不會一起匯出。' : ''), '匯出').then(function (ok) { if (ok) exportZip(ids); }); },
    listAlbum: function (b) { var L = LISTS[b.getAttribute('data-k')]; prompt('相冊名字', L.t.replace(/^AI 找到的照片$/, '')).then(function (n) { if (!n) return; DB.mkAlbum(n).then(function (a) { return DB.patch(L.ids, function (p) { if (p.albums.indexOf(a.id) < 0) p.albums.push(a.id); }).then(function () { pop(); push('album:' + a.id); }); }).catch(saveError); }); },
    listBook: function (b) { var L = LISTS[b.getAttribute('data-k')]; AL.book({ ids: L.ids, title: L.t }); }
  };
  function styleSheet(id) {
    var a = albumOf(id), all = photos();
    var s = sheet('<h3>相冊主題</h3><p class="lead">每套主題的封面、背景、字體、照片邊框與裝飾都不同。</p><div class="themes">' + STYLES.map(function (st, i) {
      return '<button class="thm gl' + (a.style === st[0] ? ' iri' : '') + '" data-st="' + st[0] + '"' + (a.style === st[0] ? ' aria-pressed="true"' : '') + '><span class="pv">' + miniStyle(st[0], albumPhotos(id, true).reverse().concat(all)) + '<span class="no">' + pad(i + 1) + '</span></span><span class="tx"><b>' + st[1] + (a.style === st[0] ? ' ✓' : '') + '</b><small>' + st[2] + '</small></span></button>';
    }).join('') + '</div>', { focus: false });
    hydrate(s.el);
    s.el.addEventListener('click', function (e) { var b = e.target.closest('[data-st]'); if (!b) return; a.style = b.getAttribute('data-st'); DB.saveAlbums(S.A).then(function () { s.close(); toast('換成「' + STN[a.style][1] + '」'); }).catch(saveError); });
  }

  // ============================================================
  // 畫面
  // ============================================================
  var TABS = [['photos', '照片', 'photo', tabPhotos], ['albums', '相冊', 'album', tabAlbums], ['mem', '回憶', 'mem', tabMem], ['create', '創作', 'create', tabCreate], ['manage', '管理', 'manage', tabManage]];
  function renderTabs() {
    var box = $('#al-tabs');
    if (!box.children.length) box.innerHTML = TABS.map(function (t) { return '<section class="al-tab" data-tab="' + t[0] + '" aria-label="' + t[1] + '"></section>'; }).join('');
    TABS.forEach(function (t) { var el = $('[data-tab="' + t[0] + '"]', box); el.classList.toggle('on', t[0] === S.tab); if (t[0] === S.tab) renderTab(t[0]); });
    nav();
  }
  function renderTab(k) {
    var t = TABS.find(function (x) { return x[0] === k; }), el = $('[data-tab="' + k + '"]');
    if (!t || !el) return;
    // 空容器不需讀取捲動位置，插入內容後也不必強制版面重新計算。
    var st = el.firstElementChild ? el.scrollTop : 0;
    if (k === 'photos') { heroEffect?.stop(); heroEffect = null; }
    detachGrids(el);
    el.innerHTML = t[3]();
    attachGrids(el,st);
    hydrate(el); avatars(el);
    if (S.sel && S.sel.root === el) {
      el.classList.add('selmode');
      for (const button of el.querySelectorAll('.th[data-id]'))
        button.classList.toggle('sel',S.sel.ids.has(button.dataset.id));
    }
    var sn = $('.hero .snow', el);
    if (sn && S.PR.hero !== false) requestAnimationFrame(function () {
      if (sn.isConnected && S.tab === k) heroSnow(sn);
    });
    var hero = $('.hero', el); if (hero && S.PR.hero === false) hero.style.display = 'none';
  }
  function heroSnow(cv) {
    heroEffect?.stop();
    if (albumRetired) return;
    const exposed = () => !V && !stack.length && S.tab === 'photos' && S.PR.hero !== false;
    heroEffect = canvasEffect(cv, exposed, (g,r) => {
      var ps = [];
      for (var i = 0; i < 40; i++) ps.push({ x: Math.random() * r.width, y: Math.random() * r.height, s: Math.random() * 1.4 + .4, v: Math.random() * .4 + .2, a: Math.random() * 6 });
      return function draw(dt) {
        g.clearRect(0, 0, r.width, r.height);
        ps.forEach(function (p) { p.y += p.v * dt; p.x += Math.sin(p.a += .01 * dt) * .3 * dt; if (p.y > r.height) { p.y = -4; p.x = Math.random() * r.width; } g.fillStyle = 'rgba(255,255,255,' + (.35 + p.s * .3) + ')'; g.beginPath(); g.arc(p.x, p.y, p.s, 0, 6.28); g.fill(); });
      };
    });
  }
  function nav() {
    syncEffects();
    var n = $('#al-nav'), i = TABS.findIndex(function (t) { return t[0] === S.tab; });
    if (!n.children.length) n.innerHTML = '<span class="ind" aria-hidden="true"></span>' + TABS.map(function (t) { return '<button data-a="tab" data-t="' + t[0] + '">' + ic(t[2]) + '<span>' + t[1] + '</span></button>'; }).join('');
    // Before the slide-in covers the previous screen, a second press
    // can otherwise reopen the same page or activate a control below it.
    if (!privacyGate) {
      n.inert=!!stack.length;
      tabsRoot.inert=!!stack.length;
    }
    n.className = 'al-nav gl' + (stack.length || S.sel || V ? ' away' : '');
    $('.ind', n).style.transform = 'translateX(' + (i * 100) + '%)';
    $$('button', n).forEach(function (b) { if (b.getAttribute('data-t') === S.tab) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); });
  }
  var rT = 0, changeId = 0;
  function reconcileViewer(force) {
    const view=V;
    if(!view || privacyGate || !albumCurrent())return;
    const same=id=>{
      const p=DB.byId(id);
      return allowedPhoto(p) && !!p.del===view.trash;
    };
    const id=view.ids[view.i];
    // Ordinary edits only need to inspect mounted slides. Don't walk a
    // whole library on every star, caption update, or background import.
    if(!force && view.ids.slice(Math.max(0,view.i-1),view.i+2).every(same))return;
    if(!same(id) && (force || DB.byId(id)?.priv && !DB.isUnlocked())) {
      closeViewer();
      return;
    }
    let before=0;
    const ids=view.ids.filter((key,i)=>{
      if(!same(key))return false;
      if(i<view.i)before++;
      return true;
    });
    if(!ids.length){closeViewer();return;}
    view.ids=ids;
    view.i=Math.min(before,ids.length-1);
    vSlides(view.ids[view.i]===id);
    vInfo();
  }
  async function checkChangedPhotos() {
    var check = ++changeId, root = $('#al');
    // 跨畫面通知不帶私人資料。先暫停展示，從同一身分的 IndexedDB 核對最新權限。
    root.classList.add('al-checking');
    try {
      const [rows,albums,prefs]=await Promise.all([DB.all(),DB.albums(),DB.prefs()]);
      if(check!==changeId)return;
      S.A=albums;S.PR=prefs;
      var revoked = S.P.some(function (p) { return !p.priv && DB.byId(p.id)?.priv; });
      S.P = albumRows(rows);
      if (privacyGate) return;
      if (revoked && !DB.isUnlocked() && $('#al-layer .ed,#al-layer .bk,#al-layer .sheet.on')) {
        guardAlbum(true);
        return;
      }
      if (S.sel && selIds().some(function (id) { return !allowedPhoto(DB.byId(id)); })) endSel();
      reconcileViewer(true);
      renderTab(S.tab);
      if (stack.length) renderPage(stack[stack.length - 1]);
    } catch {
      if (check === changeId) {
        guardAlbum(true);
        if (privacyGate) $('p', privacyGate).textContent = '讀取相簿時發生錯誤，請確認儲存權限後重試。';
      }
    } finally {
      if (check === changeId) root.classList.remove('al-checking');
    }
  }
  // A background repaint replaces the pressed button. Browsers then
  // dispatch pointerup to its replacement without dispatching a click.
  // Defer only ordinary refreshes of public navigation and selection, never a lock,
  // account/visibility change or external permission check. No synthetic
  // clicks: moving away from the button must still cancel the tap.
  function selectable(button) {
    const p = DB.byId(button.getAttribute('data-id'));
    return allowedPhoto(p) && !!p.del === !!button.closest('[data-key="sys:trash"]');
  }
  var navPress = null;
  function endNavPress() {
    var item = navPress;
    if (!item) return;
    navPress = null;
    clearTimeout(item.timer);
    if (item.pending) refresh();
  }
  document.addEventListener('pointerdown', function (e) {
    endNavPress();
    if (!e.isTrusted || !e.isPrimary || e.button !== 0 || !albumVisible ||
        privacyGate || activePin || V || !DB || DB.isUnlocked()) return;
    var button = e.target.closest('button[data-a]');
    if (!button || !button.closest('.al-tab.on,.pg.on') || button.closest('.sheet,.vw')) return;
    if (S.sel) {
      if (!S.sel.root.contains(button) || !button.matches('.th[data-a="open"]') || !selectable(button)) return;
    } else if (!button.matches('[data-a="back"],[data-a="go"],[data-a="selmode"]')) return;
    navPress = { button: button, id: e.pointerId, timer: setTimeout(endNavPress, 1500), pending: false };
  }, true);
  document.addEventListener('pointerup', function (e) {
    if (!navPress || navPress.id !== e.pointerId) return;
    // A cancelled drag may produce an up with no click.
    clearTimeout(navPress.timer);
    navPress.timer = setTimeout(endNavPress, 360);
  }, true);
  document.addEventListener('click', endNavPress, true);
  document.addEventListener('pointercancel', endNavPress, true);
  window.addEventListener('blur', endNavPress);
  function deferForNavPress() {
    if (!navPress || !navPress.button.isConnected || !albumVisible || privacyGate || DB.isUnlocked()) return false;
    if (navPress.button.matches('.th') && (!S.sel || !selectable(navPress.button))) return false;
    navPress.pending = true;
    return true;
  }
  function refresh() {
    clearTimeout(rT);
    if (privacyGate) return;
    rT = setTimeout(function () {
      if (deferForNavPress()) return;
      Promise.all([DB.all(), DB.albums(), DB.prefs()]).then(function (r) {
        if (privacyGate || deferForNavPress()) return;
        S.P = albumRows(r[0]); S.A = r[1]; S.PR = r[2];
        renderTab(S.tab);
        if (stack.length) renderPage(stack[stack.length - 1]);
        if (S.sel) selCount();
      });
    }, 40);
  }

  // ---------- 事件 ----------
  document.addEventListener('click', function (e) {
    if (privacyGate || e.target.closest('.vw,.sheet,.play-v,.ed,.bk')) return;
    var b = e.target.closest('[data-a]');
    if (!b || !$('#al').contains(b) || b.closest('[inert]')) return;
    var f = ACT[b.getAttribute('data-a')];
    if (f) { e.preventDefault(); f(b, e); }
  });
  function imageRefs(p) {
    const refs = S.A.filter(a => p.albums.includes(a.id) || a.cover === p.id)
      .map(a => a.n + (a.cover === p.id ? '（封面）' : ''));
    return '相冊與封面：' + (refs.join('、') || '無') + '。角色標記：' + p.chars.length + '。未檢查其他應用。';
  }
  function pickReplacement(p) {
    const input = document.createElement('input'), mt = p.mt;
    input.type = 'file';
    input.accept = 'image/png,image/jpeg,image/webp,image/avif';
    input.onchange = async () => {
      const file = input.files[0];
      if (!file) return;
      if (!await confirmBox('替換圖片？', imageRefs(p) + '將以「' + file.name + '」覆蓋目前編輯版，原圖仍可還原。', '替換', true)) return;
      try {
        await DB.replaceImage(p.id, file, mt);
        toast('已替換圖片');
      } catch (err) { toast(err.message || '無法替換圖片'); }
    };
    input.click();
  }
  (window.WOS?.contextMenus?.() || import('./context-menu.js')).then(({registerMenu}) => {
    registerMenu('.th[data-a="open"]', node => {
      const p = DB.byId(node.dataset.id);
      if (!p || S.sel || node.closest('.sheet') || (p.priv && !DB.isUnlocked())) return [];
      const actions = [
        {label:'預覽', icon:'◉', run:()=>openViewer([p.id],0,node)},
        {label:'多選', icon:'✓', run:()=>{startSel(); if(S.sel) ACT.open(node);}}
      ];
      if (!vis(p) || p.video) return actions;
      const fav = window.WarmthFavorites;
      const saved = fav?.list().some(x=>x.photoId===p.id);
      return actions.concat([
        {label:saved?'已加入珍藏':'加入珍藏',icon:'☆',disabled:saved?'已收藏':!fav?'尚未載入':'',run:async()=>{
          try {
            if (!await DB.archiveThumb(p.id)) return toast('圖片無法使用');
            const item=fav.add({kind:'image',photoId:p.id,text:'相簿圖片',charName:'相簿',at:p.at});
            toast(item?'已加入珍藏資料館':fav.lastError || '已收藏');
          } catch { toast('無法讀取圖片'); }
        }},
        {label:'匯出', icon:'↓', run:async()=>{
          try { const b = await DB.fullBlob(p.id); if (vis(p)) download(b,fname(p,b)); }
          catch { toast('無法讀取圖片'); }
        }},
        {label:'替換', icon:'↻', disabled:p.raw ? '原始格式不支援替換' : '', run:()=>pickReplacement(p)},
        {label:'查看引用', icon:'↗', run:()=>{
          const box = sheet('<h3>查看引用</h3><p class="lead">'+esc(imageRefs(p))+'</p><button class="pill pri">關閉</button>');
          box.el.querySelector('button').onclick = ()=>box.close();
        }}
      ]);
    }, {
      // Selection and sheet thumbnails have no menu. Do not start the
      // timer that suppresses the click after a context-menu gesture.
      longPress: node => !S.sel && !node.closest('.sheet')
    });
  }).catch(()=>{ /* With an older offline shell the other controls still work. */ });
  $('#al-file').addEventListener('change', function (e) { var fs = Array.prototype.slice.call(e.target.files || []); if (fs.length) importSheet(fs); });
  // 也可以把檔案拖進來、或貼上剪貼簿裡的圖片
  document.addEventListener('dragover', function (e) { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) { e.preventDefault(); document.body.classList.add('al-drop'); } });
  document.addEventListener('dragleave', function (e) { if (!e.relatedTarget) document.body.classList.remove('al-drop'); });
  document.addEventListener('drop', function (e) {
    document.body.classList.remove('al-drop');
    var fs = e.dataTransfer ? Array.prototype.slice.call(e.dataTransfer.files || []).filter(function (f) { return /^(image|video)\//.test(f.type) || /\.(heic|heif|avif)$/i.test(f.name); }) : [];
    if (!fs.length) return; e.preventDefault(); IMP = {}; importSheet(fs);
  });
  document.addEventListener('paste', function (e) {
    if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
    var fs = Array.prototype.slice.call((e.clipboardData && e.clipboardData.files) || []).filter(function (f) { return /^image\//.test(f.type); });
    if (fs.length) { e.preventDefault(); IMP = {}; importSheet(fs); }
  });
  document.addEventListener('input', function (e) {
    if (e.target.id !== 'al-q') return;
    var pg = stack[stack.length - 1]; if (!pg || pg.key.indexOf('search') !== 0) return;
    clearTimeout(pg.qt); pg.qt = setTimeout(function () { pg.opts.q = e.target.value; var pos = e.target.selectionStart; renderPage(pg); var q = $('#al-q', pg.el); if (q) { q.focus(); try { q.setSelectionRange(pos, pos); } catch (er) { /* 略過 */ } } }, 260);
  });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') { if (activePin) activePin.close(); else if (privacyGate) return; else if (V) closeViewer(); else if (S.sel) endSel(); else if (stack.length) pop(); } });
  // 外殼的返回：先關檢視器、再退頁
  if (W) {
    var oBack = W.handleBack;
    W.handleBack = function () {
      if (activePin) { activePin.close(); return true; }
      if (privacyGate) return false;
      var top = $('.ed.on,.bk.on'); if (top && window.AL && AL.closeTop && AL.closeTop()) return true;
      var sh = $$('.sheet.on'); if (sh.length) { var sc = $$('.scrim.on'); if (sc.length) sc[sc.length - 1].click(); return true; }
      if (V) { closeViewer(); return true; }
      if (S.sel) { endSel(); return true; }
      if (stack.length) { pop(); return true; }
      return oBack ? oBack() : false;
    };
    W.hasBack = function () { return true; };
  }
  // 虛擬桌面關閉、切換應用、切到其他瀏覽器分頁、頁面快取都必須重新驗證。
  // 保留編輯中的畫布，鎖定期間整個檢視器、抽屜和編輯器都不可見或互動。
  var albumVisible = !document.hidden, privacyGate = null, activePin = null, pinEpoch = 0;
  function removeGate() {
    if (!privacyGate) return;
    privacyGate.remove();
    privacyGate = null;
    if (V) {
      if (!DB.isUnlocked() || !allowedPhoto(cur()) || !!cur().del!==V.trash)closeViewer();
      else {vSlides(true);vInfo();}
    }
    for(const view of windows.values())view.schedule();
    syncEffects();
    $('#al').classList.remove('al-protected');
    Array.from($('#al').children).forEach(function (el) {
      if (!el.hasAttribute('data-al-protected')) return;
      el.removeAttribute('data-al-protected');
      el.inert = false;
      el.style.removeProperty('display');
    });
  }
  function showPublicAlbum() {
    if (privacyGate && $('#al-layer .ed,#al-layer .sheet.on') &&
        !window.confirm('回到一般相簿會關閉目前畫面，未儲存的編輯會遺失。確定繼續？')) return;
    ++pinEpoch;
    if (activePin) activePin.close();
    if (V) closeViewer();
    if (S.sel) endSel();
    while (window.AL?.closeTop?.()) { /* 關閉電子書及編輯器 */ }
    $$('#al-layer .scrim.on').forEach(function (el) { el.click(); });
    $('#al-layer').replaceChildren();
    stack.length = 0;
    detachGrids();
    $('#al-stack').replaceChildren();
    $('#al-tabs').replaceChildren();
    CTX = {};
    DB.lock();
    S.P = albumRows(S.P);
    removeGate();
    renderTabs();
    $('#al-nav button[aria-current="page"]')?.focus({preventScroll:true});
  }
  function guardAlbum(force) {
    ++pinEpoch;
    if (activePin) activePin.close();
    DB?.cancelUnlock?.();
    if (!DB || (!force && !DB.isUnlocked()) || privacyGate) return;
    var root = $('#al');
    privacyGate = document.createElement('section');
    syncEffects();
    privacyGate.className = 'al-gate';
    privacyGate.setAttribute('role', 'dialog');
    privacyGate.setAttribute('aria-modal', 'true');
    privacyGate.setAttribute('aria-label', '私密相冊已上鎖');
    privacyGate.innerHTML = '<div class="al-gate-card">' + ic('lock') + '<h2>私密相冊已上鎖</h2>' +
      '<p>重新解鎖可回到剛才的畫面。</p><button class="pill pri" type="button">重新解鎖</button>' +
      '<button class="pill" type="button">回到一般相簿</button></div>';
    var btns = $$('button', privacyGate);
    btns[0].onclick = function () { pinPad(); };
    btns[1].onclick = showPublicAlbum;
    $$('#al audio,#al video').forEach(function (el) { el.pause(); });
    root.classList.add('al-protected');
    Array.from(root.children).forEach(function (el) {
      if (el.inert || el.style.display === 'none') return;
      el.inert = true;
      el.setAttribute('data-al-protected','');
      el.style.setProperty('display','none','important');
    });
    root.appendChild(privacyGate);
    DB.lock();
  }
  function albumVisibility(visible) {
    albumVisible = visible;
    syncEffects();
    if (!visible) { V?.suspend?.();endNavPress();guardAlbum(); }
    else if (privacyGate) $('button', privacyGate)?.focus({preventScroll:true});
    else for (const view of windows.values()) view.schedule();
  }
  if (W?.onVisibility) W.onVisibility(albumVisibility);
  else document.addEventListener('visibilitychange', function () { albumVisibility(!document.hidden); });
  window.addEventListener('pagehide', function () { albumVisibility(false); });
  window.addEventListener('wos:discard',function(){
    if(V)closeViewer();
    clearSlides($('#al-layer'));
    detachGrids();
    io?.disconnect();
  },{once:true});
  window.addEventListener('pageshow', function () { if (!W?.onVisibility) albumVisibility(!document.hidden); });

  // ---------- 給 album-studio.js 用 ----------
  window.AL = {
    S: S, DB: DB, W: W, $: $, $$: $$, esc: esc, ic: ic, I: I, toast: toast, sheet: sheet, confirmBox: confirmBox, prompt: prompt, pickPhotos: pickPhotos, pickAlbum: pickAlbum,
    photos: photos, albumOf: albumOf, albumPhotos: albumPhotos, charPhotos: charPhotos, md: md, ymd: ymd, ymdZh: ymdZh, hm: hm, pad: pad, hydrate: hydrate, bg: bg, push: push, refresh: refresh,
    STYLES: STYLES, STN: STN, KN: KN, fxRun: fxRun, vib: vib, shrinkData: shrinkData, nav: nav,
    viewerRefresh: function () { if (V) { vSlides(true); vInfo(); } }
  };

  // ---------- 開始 ----------
  var tabsRoot = $('#al-tabs');
  function finishLoad() {
    tabsRoot.removeAttribute('aria-busy');
    tabsRoot.setAttribute('aria-label', '相簿');
  }
  function unavailable(message) {
    S.ready = false;
    tabsRoot.innerHTML = '<div class="empty gl" role="alert" style="margin:80px 16px"><b>相簿打不開</b><p>' + esc(message) +
      '</p><div class="row"><button type="button" class="pill" data-a="home">回主畫面</button>' +
      '<button type="button" class="pill pri" data-retry>重新讀取</button></div></div>';
    tabsRoot.querySelector('[data-retry]').addEventListener('click', function () {
      if (!DB) { location.reload(); return; }
      loadAlbum(true);
    }, { once: true });
    finishLoad();
  }
  if (!DB) { unavailable('這個瀏覽器不能存照片。'); return; }
  DB.on(function (what) {
    // Viewing changes only the recent count and order. Replacing all the
    // thumbnails here also detaches the source of the closing transition.
    if (what==='viewed' && S.tab!=='albums' && stack.at(-1)?.key!=='sys:recentView')return;
    if (what === 'lock' || what === 'external-lock' || what === 'external-pin' || what === 'external') endNavPress();
    if (what === 'external-lock') { guardAlbum(true); return; }
    if (what === 'lock') {
      // The store revokes its own URLs. Retire the viewer and windowed
      // previews as well, including requests resolved after the PIN changed.
      for (const view of windows.values()) view.drop();
      if(V) {
        ++V.batch;
        V.suspend?.();
        if(!privacyGate && !allowedPhoto(cur()))closeViewer();
      }
      clearSlides($('#al-layer'));
      if(privacyGate)return;
      if(V)vSlides(true);
    }
    if (what === 'external-pin') {
      ++pinEpoch;
      if (activePin) activePin.close();
    }
    if (what === 'external') { checkChangedPhotos(); return; }
    if (what === 'photos')reconcileViewer(false);
    refresh();
  });
  // Signal the shell after the first usable tab or an actionable error. The
  // shell's fallback still exposes a loading state on very slow devices.
  async function loadAlbum(retry) {
    detachGrids(tabsRoot);
    tabsRoot.replaceChildren();
    tabsRoot.setAttribute('aria-busy', 'true');
    tabsRoot.setAttribute('aria-label', '正在讀取相簿');
    try {
      var r = await Promise.all([DB.all(), DB.albums(), DB.prefs()]);
      S.P = albumRows(r[0]); S.A = r[1]; S.PR = r[2]; S.zoom = S.PR.zoom || 'day'; S.ready = true;
      renderTabs();
      finishLoad();
      if (retry) $('#al-nav button[aria-current="page"]')?.focus({ preventScroll: true });
    } catch (e) {
      unavailable(e?.name === 'BlockedError' ? '請先關閉其他分頁裡的相簿，再重新讀取。' :
        '暫時讀不到這台裝置的相簿。請確認瀏覽器允許儲存網站資料，然後再試一次。');
      return;
    }
    if (CL) { CL.onChange(function () { cloudPaint(); }); CL.auto(); }
    setTimeout(function () { autoRun(true); }, 1200);
    // 照片頁只讀照片本身的標記。角色清單晚到時，保留圖片、按鈕和鍵盤焦點。
    loadChars().then(function () { if (S.CH.length && S.tab !== 'photos') renderTab(S.tab); openChar(); });
    // 網址帶 #ai／#import／#album=… 直接打開
    var h = location.hash.slice(1);
    if (h === 'ai') aiSheet(); else if (h === 'import') importPick(); else if (/^album=/.test(h)) push('album:' + h.slice(6));
    else openLinked();
  }
  if (W && W.onVisibility) { var auT = 0; W.onVisibility(function (on) { clearTimeout(auT); if (on && S.ready) auT = setTimeout(function () { autoRun(true); }, 1200); }); }
  var initial = loadAlbum(false);
  if (W && W.hold) W.hold(initial);
})();
