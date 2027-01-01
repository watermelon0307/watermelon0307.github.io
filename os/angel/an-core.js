/* ANGEL.NET 2 · 共用（an-core.js）：小工具、呼叫後端與錯誤分類、六種狀態（正常、載入、空白、失敗、離線、權限不足）、
 * 抽屜／側欄、頭像與「AI」標示、動作分派。其他模組都掛在 window.AN 上。 */
(function () {
  'use strict';
  var W = window.WOS || {};
  var root = document.getElementById('anroot');
  var AN = window.AN = {
    W: W, root: root, LIVE: !!(W.live && W.api),
    main: document.getElementById('anmain'), aside: document.getElementById('anaside'),
    sheetEl: document.getElementById('ansheet'), scrim: document.getElementById('anscrim'),
    S: { tab: 'feed', cfg: null, me: null, unread: 0, model: null, quiet: false }
  };

  // 「直播」分頁的子頁（直播・電台・深夜故事）登記：an-main.js 載入後換成真的 AN.addSub，這之前先排隊
  AN.subQueue = [];
  AN.addSub = function (tab, id, o) { AN.subQueue.push([tab, id, o]); return true; };

  // ---------- 小工具 ----------
  AN.esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  AN.svg = function (d) { return '<svg viewBox="0 0 24 24" aria-hidden="true">' + d + '</svg>'; };
  AN.IC = {
    heart: '<path d="M12 19.5s-7-4.3-7-9.4A3.8 3.8 0 0 1 12 8a3.8 3.8 0 0 1 7 2.1c0 5.1-7 9.4-7 9.4z"/>',
    chat: '<path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-6l-4 3.5v-3.5h-1a2 2 0 0 1-2-2z"/>',
    quote: '<path d="M7 7h6M7 11h10M7 15h4"/><path d="M4.5 5.5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v13a1 1 0 0 1-1 1h-13a1 1 0 0 1-1-1z"/>',
    star: '<path d="M12 4l2.4 5 5.4.7-4 3.7 1 5.4L12 16.2 7.2 18.8l1-5.4-4-3.7 5.4-.7z"/>',
    more: '<circle cx="6" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="18" cy="12" r="1.2"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>', chev: '<path d="M9 6l6 6-6 6"/>', back: '<path d="M15 5l-7 7 7 7"/>',
    feed: '<path d="M5 5.5h14M5 10h14M5 14.5h9M5 19h6"/>', follow: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.5 19c.7-3.2 3-5 5.5-5s4.8 1.8 5.5 5M16 8h5M18.5 5.5v5"/>',
    comm: '<circle cx="8" cy="9" r="2.6"/><circle cx="16" cy="9" r="2.6"/><path d="M3 18.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4M11 18.5c.6-2.6 2.6-4 5-4s4.4 1.4 5 4"/>',
    event: '<rect x="4" y="5.5" width="16" height="14" rx="2.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    people: '<circle cx="12" cy="8.5" r="3.5"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>',
    news: '<path d="M5 5.5h11v13H6.5A1.5 1.5 0 0 1 5 17zM16 9h3v8.5a1 1 0 0 1-1 1H16M8 9h5M8 12.5h5M8 16h3"/>',
    info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5.5M12 7.8v.1"/>', wifi: '<path d="M3.5 9.5a12 12 0 0 1 17 0M6.5 12.8a7.5 7.5 0 0 1 11 0M9.6 16a3 3 0 0 1 4.8 0"/><path d="M3 3l18 18"/>',
    moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>', lock: '<rect x="5" y="10.5" width="14" height="10" rx="2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/>',
    send: '<path d="M20.5 3.5 10.2 13.8M20.5 3.5l-6.2 17-4.1-6.7-6.7-4.1z"/>', trash: '<path d="M5 7h14M9.5 7V5h5v2M7 7l1 12.5h8L17 7"/>',
    live: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>'
  };
  function pad(n) { return ('0' + n).slice(-2); }
  AN.timeHTML = function (at,mode) {
    if (typeof at!=='number' || !Number.isFinite(at) || Math.abs(at)>8640000000000000)
      return '<span class="an-sub">時間不明</span>';
    const css=mode==='space'?' class="an-sp-t"':'';
    return '<time'+css+' datetime="' + new Date(at).toISOString() + '"' + (mode?'':' title="'+AN.full(at)+'"') +
      '>' + AN.when(at) + '</time>';
  };
  AN.when = function (t) {
    var d = new Date(t), n = new Date(), m = Math.round((n - d) / 60000);
    if (m < 1) return '剛剛';
    if (m < 60) return m + ' 分鐘前';
    if (d.toDateString() === n.toDateString()) return pad(d.getHours()) + ':' + pad(d.getMinutes());
    var y = new Date(n.getFullYear(), n.getMonth(), n.getDate() - 1);
    if (d.toDateString() === y.toDateString()) return '昨天 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    return (d.getMonth() + 1) + '/' + d.getDate();
  };
  AN.full = function (t) { var d = new Date(t); return d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()); };
  function hue(id) { var h = 0, s = String(id || ''); for (var i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 360; return h; }
  AN.hue = hue;
  AN.av = function (v, sz) {
    v = v || {};
    var st = 'style="--h:' + hue(v.id) + (sz ? ';--sz:' + sz + 'px' : '') + '"';
    if (v.sys) return '<span class="an-av sys" ' + st + ' aria-hidden="true">' + AN.svg(AN.IC.news) + '</span>';
    if (v.avatar && /^(https?:|data:image\/|blob:|\/|\.\.?\/)/.test(v.avatar)) return '<span class="an-av" ' + st + ' aria-hidden="true"><img alt="" loading="lazy" decoding="async" src="' + AN.esc(v.avatar) + '"></span>';
    return '<span class="an-av" ' + st + ' aria-hidden="true">' + AN.esc(Array.from(String(v.name || '?'))[0] || '?') + '</span>';
  };
  // 「AI」標示：除了你自己，每個帳號都有；城市新聞是系統帳號
  AN.badge = function (v) {
    if (!v || v.id === 'me') return '';
    return v.sys ? '<span class="an-ai sys" title="系統帳號：只整理真的發生過的事">系統</span>' : '<span class="an-ai" title="AI 角色帳號，不是真人">AI</span><span class="an-sr">（AI 角色帳號）</span>';
  };
  AN.name = function (v) { return '<b>' + AN.esc(v ? v.name : '') + '</b>' + AN.badge(v); };

  // ---------- 呼叫後端 ----------
  // 錯誤分類：offline（沒有接上餘溫）／denied（403）／missing（404）／busy（503）／bad（400）／server（其他）
  AN.api = function (path, body, method, signal) {
    if (!AN.LIVE) { var e0 = new Error('沒有接上餘溫'); e0.kind = 'offline'; return Promise.reject(e0); }
    var opt = body === undefined ? (method ? { method: method } : {}) : { method: method || 'POST', body: body };
    if (signal) opt.signal=signal;
    return W.api(path,opt).then(result=>{
      const unchangedTick=path==='/api/an/tick' && !(result?.made || result?.stories || result?.likes || result?.ai || result?.news);
      // Saving a local playback point or looking up a passage does not
      // change a post. Keep the reader's position when returning to the feed.
      const personalFM=path.startsWith('/api/an/fm/story/')||path==='/api/an/fm/album'||path==='/api/an/fm/shelf'||/^\/api\/an\/rooms\/[^/]+\/band\/partners$/.test(path)||/^\/api\/an\/rooms\/[^/]+\/fm\/(library|search|studio|special|relay|lineup)$/.test(path);
      const preview=/^\/api\/an\/community\/[^/]+\/slots$/.test(path);
      if (opt.method && opt.method!=='GET' && !preview && !path.endsWith('/react') && !unchangedTick && !personalFM) AN.invalidateTabs?.();
      return result;
    }).catch(function (e) {
      var s = e && e.status;
      e.kind = s === 403 ? 'denied' : s === 404 ? 'missing' : s === 503 ? 'busy' : s === 400 ? 'bad' : !s && /offline|Failed to fetch|NetworkError/i.test(String(e && e.message)) ? 'offline' : 'server';
      throw e;
    });
  };
  AN.why = function (e) {
    var k = e && e.kind, m = e && e.message || '';
    if (k === 'offline') return '沒有接上餘溫：請從餘溫的「聊天」打開 ANGEL.NET。';
    if (k === 'denied') return '沒有權限：' + (m || '這個動作只有帳號本人能做');
    if (k === 'missing') return m || '找不到，可能已經被刪除了';
    if (k === 'busy') return m || 'ANGEL.NET 還沒載入完成，等一下再試';
    return m || '出了點問題，等一下再試';
  };

  // ---------- 六種狀態 ----------
  AN.skel = function (n) {
    var h = '<div class="an-skel" role="status" aria-label="載入中">';
    for (var i = 0; i < (n || 3); i++) h += '<div><i class="c"></i><span><i style="height:12px;width:40%"></i><i style="height:12px"></i><i style="height:12px;width:70%"></i></span></div>';
    return h + '</div>';
  };
  AN.empty = function (title, desc, act) {
    return '<div class="an-state"><h3>' + AN.esc(title) + '</h3>' + (desc ? '<p>' + AN.esc(desc) + '</p>' : '') + (act || '') + '</div>';
  };
  AN.fail = function (e, retry) {
    var k = e && e.kind;
    if (k === 'offline') return '<div class="an-state"><h3>現在打不開</h3><p>' + AN.esc(AN.why(e)) + '</p><button type="button" class="an-btn ghost sm" data-a="home">回主畫面</button></div>';
    if (k === 'denied') return '<div class="an-state err"><h3>沒有權限</h3><p>' + AN.esc(AN.why(e)) + '</p></div>';
    if (k === 'missing') return '<div class="an-state"><h3>找不到</h3><p>' + AN.esc(AN.why(e)) + '</p></div>';
    return '<div class="an-state err"><h3>沒有載入成功</h3><p>' + AN.esc(AN.why(e)) + (navigator.onLine === false ? '（裝置目前離線）' : '') + '</p>' + (retry ? '<button type="button" class="an-btn ghost sm" data-a="' + retry + '">重試</button>' : '') + '</div>';
  };

  // ---------- 提示 ----------
  var toastEl = document.getElementById('antoast'), tT = 0;
  AN.toast = function (m) { toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tT); tT = setTimeout(function () { toastEl.classList.remove('on'); }, 2600); };

  // ---------- 抽屜（手機、平板）與右側欄（電腦） ----------
  // 抽屜可以疊：在個人頁裡按封鎖、在社群裡發文，關掉後回到原本那一層（不重新載入）
  var sheetOn = null, lastFocus = null, stack = [];
  // 抽屜下層是脫離 DOM 的 DocumentFragment。授權改變要連下層一起清空，
  // 但只重讀目前看得見的個人頁。返回時才讀其餘頁面。
  AN.refreshProfiles = function (visible) {
    function invalidate(root) {
      const box=root && root.querySelector('.an-sh-b');
      if (box && box.refreshProfile) box.refreshProfile(visible && box.isConnected);
    }
    invalidate(AN.aside);
    invalidate(AN.sheetEl);
    stack.forEach(p=>invalidate(p.frag));
  };
  function wideAside() { return window.matchMedia && window.matchMedia('(min-width: 1180px)').matches; }
  AN.reduce = function () { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { return false; } };
  // AN.panel({ title, body, aside: 寬螢幕可以放右側欄, key, flush })：回傳裝內容的元素
  let sheetFocus;
  AN.panel = function (o) {
    clearTimeout(sheetFocus);
    var head = '<div class="an-sh-h"><h2>' + AN.esc(o.title || '') + '</h2><button type="button" class="an-ic" data-a="close" aria-label="' + (stack.length || sheetOn ? '返回' : '關閉') + '">' + AN.svg(sheetOn ? AN.IC.back : AN.IC.close) + '</button></div>';
    var inner = '<div class="an-sh-b' + (o.flush ? ' flush' : '') + '">' + (o.body || '') + '</div>';
    if (o.aside && wideAside()) {
      closeSheet(true, true);
      AN.aside.innerHTML = head.replace(AN.IC.back, AN.IC.close) + inner;
      AN.aside.hidden = false; AN.aside.__key = o.key || '';
      return AN.aside.querySelector('.an-sh-b');
    }
    if (sheetOn) {
      var frag = document.createDocumentFragment();
      while (AN.sheetEl.firstChild) frag.appendChild(AN.sheetEl.firstChild);
      stack.push({ frag: frag, key: sheetOn, label: AN.sheetEl.getAttribute('aria-label') || '', focus: document.activeElement });
    } else lastFocus = document.activeElement;
    AN.sheetEl.innerHTML = '<span class="an-grab" aria-hidden="true"></span>' + head + inner;
    AN.sheetEl.setAttribute('aria-label', o.title || '');
    var was = !AN.sheetEl.hidden && AN.sheetEl.classList.contains('on');
    AN.sheetEl.hidden = false; AN.scrim.hidden = false;
    sheetOn = o.key || 'sheet';
    if (!was) requestAnimationFrame(function () { requestAnimationFrame(function () { if (sheetOn) { AN.sheetEl.classList.add('on'); AN.scrim.classList.add('on'); } }); });
    const body=AN.sheetEl.querySelector('.an-sh-b');
    const initial=document.activeElement;
    sheetFocus=setTimeout(function () {
      // Do not steal a keystroke from an editor that became usable before
      // the sheet transition finished. A newer sheet owns its own focus.
      if(!sheetOn||!body.isConnected||document.hidden||AN.sheetEl.contains(document.activeElement))return;
      if(document.activeElement!==initial&&document.activeElement!==document.body)return;
      const f=body.querySelector('[data-focus]')||AN.sheetEl.querySelector('.an-sh-h button');
      if(f)try{f.focus({preventScroll:true});}catch(e){ /* 略過 */ }
    },80);
    return body;
  };
  // closeSheet()：關掉最上面一層（下面還有就回到那一層）；all＝全部關掉；now＝不等動畫
  function closeSheet(now, all) {
    if (!sheetOn) return false;
    clearTimeout(sheetFocus);
    if (stack.length && !all) {
      var prev = stack.pop();
      AN.sheetEl.innerHTML = '';
      AN.sheetEl.appendChild(prev.frag);
      AN.sheetEl.setAttribute('aria-label', prev.label);
      sheetOn = prev.key;
      const box=AN.sheetEl.querySelector('.an-sh-b');
      if(box?.resumeProfile)box.resumeProfile();
      if (prev.focus && prev.focus.isConnected) try { prev.focus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      return true;
    }
    stack = [];
    sheetOn = null;
    AN.sheetEl.classList.remove('on'); AN.scrim.classList.remove('on');
    var done = function () { if (!sheetOn) { AN.sheetEl.hidden = true; AN.scrim.hidden = true; AN.sheetEl.innerHTML = ''; } };
    if (now || AN.reduce()) done(); else setTimeout(done, 360);
    if (lastFocus && lastFocus.isConnected && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
    return true;
  }
  AN.closeSheet = closeSheet;
  AN.closeAside = function () { if (AN.aside.hidden) return false; AN.aside.hidden = true; AN.aside.innerHTML = ''; AN.aside.__key = ''; return true; };
  AN.sheetOpen = function () { return !!sheetOn; };
  AN.scrim.addEventListener('click', function () { closeSheet(false, true); });
  // 往下拉抽屜關閉（只在頂端握把那一列）
  (function () {
    var y0 = null, dy = 0;
    AN.sheetEl.addEventListener('pointerdown', function (e) {
      // 平板、電腦上抽屜是置中的對話框，不用拉
      if (!e.target.closest('.an-sh-h, .an-grab') || e.target.closest('button') || (window.matchMedia && window.matchMedia('(min-width: 760px)').matches)) return;
      y0 = e.clientY; dy = 0; AN.sheetEl.style.transition = 'none'; });
    AN.sheetEl.addEventListener('pointermove', function (e) { if (y0 == null) return; dy = Math.max(0, e.clientY - y0); AN.sheetEl.style.transform = 'translateY(' + dy + 'px)'; });
    var end = function () { if (y0 == null) return; y0 = null; AN.sheetEl.style.transition = ''; AN.sheetEl.style.transform = ''; if (dy > 90) closeSheet(); };
    AN.sheetEl.addEventListener('pointerup', end); AN.sheetEl.addEventListener('pointercancel', end);
  })();

  // ---------- 動作分派：data-a="名字" ----------
  var acts = {};
  AN.on = function (name, fn) { acts[name] = fn; };
  root.addEventListener('click', function (e) {
    var el = e.target.closest('[data-a]');
    if (!el || !root.contains(el) || el.disabled) return;
    var a = el.getAttribute('data-a');
    if (a === 'close') { if (AN.aside.contains(el)) AN.closeAside(); else closeSheet(); return; }
    if (acts[a]) { e.preventDefault(); acts[a](el, e); }
  });
  root.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') { if (closeSheet()) e.preventDefault(); else if (AN.closeAside()) e.preventDefault(); }
  });
  AN.on('home', function () { if (W.back) W.back(); else location.href = 'Home.dc.html'; });

  // ---------- 共用分頁：個人頁的貼文、社群的討論 ----------
  // 後端每頁回 more／moreId（yw-angel.js 的 cursorOf 驗證），這裡原樣帶回 /api/an/feed，不解析。
  // 只接在同一個 section 的 .an-list 後面；已經在畫面上的貼文不再加一次，頁面重畫後晚到的回應直接丟掉。
  // as（選填，只配 author）：我的空間的訪客預覽用別人的角度翻頁（後端同一套可見規則），接上的卡片是唯讀的預覽卡
  var PAGE_KEYS = { author: 1, community: 1 };
  AN.pageBtn = function (k, id, r, label, as) {
    if (!r || !r.more || !PAGE_KEYS[k]) return '';
    return '<button type="button" class="an-btn ghost sm an-more" data-a="page" data-k="' + k + '" data-id="' + AN.esc(id) + '" data-before="' + AN.esc(String(r.more)) +
      '" data-cursor="' + AN.esc(r.moreId || '') + '" data-label="' + AN.esc(label) + '"' + (as && k === 'author' ? ' data-as="' + AN.esc(as) + '"' : '') + '>' + AN.esc(label) + '</button>';
  };
  AN.on('page', function (btn) {
    var k = btn.getAttribute('data-k'), sec = btn.closest('section'), list = sec && sec.querySelector('.an-list');
    if (btn.getAttribute('aria-busy') === 'true' || !list || !PAGE_KEYS[k]) return;
    var before = btn.getAttribute('data-before'), cursor = btn.getAttribute('data-cursor') || '', label = btn.getAttribute('data-label') || '載入更早的';
    var current = function () { return btn.isConnected && list.isConnected && btn.getAttribute('data-before') === before && (btn.getAttribute('data-cursor') || '') === cursor; };
    btn.setAttribute('aria-busy', 'true');
    btn.textContent = '載入中…';
    var as = btn.getAttribute('data-as') || '';
    AN.api('/api/an/feed?' + k + '=' + encodeURIComponent(btn.getAttribute('data-id')) + '&before=' + encodeURIComponent(before) + '&beforeId=' + encodeURIComponent(cursor) + (as ? '&as=' + encodeURIComponent(as) : '')).then(function (r) {
      if (!current()) return;
      var have = new Set(Array.prototype.map.call(list.children, function (x) { return x.getAttribute('data-post'); }));
      var fresh = (r.posts || []).filter(function (p) { return p && !have.has(p.id); });
      AN.remember(fresh);
      list.insertAdjacentHTML('beforeend', fresh.map(function (p) { return AN.postHTML(p, as ? { preview: true } : undefined); }).join(''));
      if (r.more && (String(r.more) !== before || (r.moreId || '') !== cursor)) {
        btn.setAttribute('data-before', String(r.more));
        btn.setAttribute('data-cursor', r.moreId || '');
        btn.textContent = label;
      } else {
        var had = document.activeElement === btn, end = document.createElement('p');
        end.className = 'an-hint an-end'; end.tabIndex = -1; end.textContent = '沒有更早的了';
        btn.replaceWith(end);
        if (had) try { end.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
      }
    }).catch(function (e) {
      if (!current()) return;
      btn.textContent = e && e.kind === 'bad' ? label : '再試一次';
      AN.toast('沒有載入：' + AN.why(e));
    }).finally(function () {
      btn.removeAttribute('aria-busy');
      // 等待中疊了別的抽屜（這一頁暫時拿下來）：回來時按鈕恢復原樣，可以再按一次
      if (btn.textContent === '載入中…') btn.textContent = label;
    });
  });

  // ---------- 頁面骨架 AN.page：封面、頭像、名字、簡介、數字、動作（追蹤／加入／發文）、分頁的內容 ----------
  // 「我的空間」先用；角色個人頁、社團之後改用同一個（N3）。回傳 HTML，放進 AN.panel 回傳的元素即可。
  // o = { key, who: 帳號（頭像、封面的顏色）, title, badge, sub: [字], bio, chips: [字], stats: [[數字, 名稱, 屬性]],
  //       actions: 按鈕 HTML（每一顆都要真的能用）, note: 說明, after: 說明下面、分頁上面的 HTML, tabs: [{ id, label, count, html }], tab: 先開哪一個,
  //       cover: { kind: 'auto'|'color'|'image'|'avatar', a, b: 純色的深淺兩色, url: 上傳的照片 /uploads/…（avatar：角色的頭像） }, accent: 主題色（#rrggbb）,
  //       cls: 外層多加的 class（角色主頁加 an-prof，和舊版個人頁同一個鉤子） }
  // 每個分頁是一個 <section role="tabpanel">：貼文分頁裡放 AN.listHTML(...) + AN.pageBtn(...)，「載入更早的」照 N2 的游標接在同一個 section 後面。
  // 封面預設是用帳號的顏色畫的底色；「我的空間」可以換成純色或你自己上傳的照片（AN.coverHTML，編輯抽屜的預覽也用它）。
  var pageSeq = 0, HEX = /^#[0-9a-f]{6}$/i, UP = /^\/uploads\/(?!\.)[\w.-]{1,180}$/;
  AN.coverHTML = function (who, c, cls) {
    c = c || {};
    var k = ' class="an-cover' + (cls ? ' ' + cls : '');
    if (c.kind === 'image' && UP.test(c.url || '')) return '<div' + k + ' img" aria-hidden="true"><img alt="" decoding="async" src="' + AN.esc(c.url) + '"></div>';
    // 角色主頁（N7）：TA 既有的頭像放大、模糊當封面（不是生成的圖）；網址規則和 AN.av 一樣
    if (c.kind === 'avatar' && typeof c.url === 'string' && /^(https?:|data:image\/|blob:|\/|\.\.?\/)/.test(c.url)) return '<div' + k + ' img av" style="--h:' + hue(who && who.id) + '" aria-hidden="true"><img alt="" decoding="async" src="' + AN.esc(c.url) + '"></div>';
    if (c.kind === 'color' && HEX.test(c.a || '') && HEX.test(c.b || '')) return '<div' + k + ' solid" style="--cv-a:' + c.a + ';--cv-b:' + c.b + '" aria-hidden="true"></div>';
    return '<div' + k + '" style="--h:' + hue(who && who.id) + '" aria-hidden="true"></div>';
  };
  AN.page = function (o) {
    var n = ++pageSeq, who = o.who || {}, tabs = (o.tabs || []).filter(function (t) { return t && t.id; });
    var cur = tabs.some(function (t) { return t.id === o.tab; }) ? o.tab : tabs.length ? tabs[0].id : '';
    var acc = HEX.test(o.accent || '') ? o.accent : '';
    var h = '<div class="an-page' + (o.cls ? ' ' + AN.esc(o.cls) : '') + (acc ? ' has-acc' : '') + '" data-key="' + AN.esc(o.key || '') + '"' + (acc ? ' style="--pa:' + acc + '"' : '') + '>' +
      AN.coverHTML(who, o.cover) +
      '<div class="an-page-h">' + AN.av(who, 84) + (o.actions ? '<div class="an-btns an-page-acts">' + o.actions + '</div>' : '') + '</div>' +
      '<div class="an-page-t"><h3>' + AN.esc(o.title || who.name || '') + (o.badge || '') + '</h3>' +
      (o.sub && o.sub.length ? '<div class="an-sub">' + o.sub.map(AN.esc).join('<span aria-hidden="true">·</span>') + '</div>' : '') + '</div>';
    if (o.bio) h += '<p class="an-bio">' + AN.esc(o.bio) + '</p>';
    if (o.chips && o.chips.length) h += '<div class="an-chips">' + o.chips.map(function (x) { return '<span class="an-chip">' + AN.esc(x) + '</span>'; }).join('') + '</div>';
    if (o.stats && o.stats.length) h += '<div class="an-stats">' + o.stats.map(function (x) { return '<div><b' + (x[2] ? ' ' + x[2] : '') + '>' + AN.esc(x[0]) + '</b><small>' + AN.esc(x[1]) + '</small></div>'; }).join('') + '</div>';
    if (o.note) h += '<p class="an-hint">' + o.note + '</p>';
    if (o.after) h += o.after;
    if (tabs.length) {
      h += '<div class="an-ptabs" role="tablist" aria-label="' + AN.esc(o.title || '頁面') + ' 的內容">' + tabs.map(function (t) {
        var on = t.id === cur;
        return '<button type="button" role="tab" id="an-pt-' + n + '-' + t.id + '" aria-controls="an-pp-' + n + '-' + t.id + '" aria-selected="' + on + '" tabindex="' + (on ? 0 : -1) + '" data-a="ptab" data-tab="' + AN.esc(t.id) + '">' +
          AN.esc(t.label) + (t.count != null ? '<small>' + AN.esc(t.count) + '</small>' : '') + '</button>';
      }).join('') + '</div>';
      h += tabs.map(function (t) {
        return '<section class="an-ppanel" role="tabpanel" id="an-pp-' + n + '-' + t.id + '" aria-labelledby="an-pt-' + n + '-' + t.id + '" data-tab="' + AN.esc(t.id) + '"' + (t.id === cur ? '' : ' hidden') + '>' + (t.html || '') + '</section>';
      }).join('');
    }
    return h + '</div>';
  };
  function pageTab(btn, focus) {
    var bar = btn && btn.closest('.an-ptabs'), pg = bar && bar.closest('.an-page');
    if (!pg) return;
    var t = btn.getAttribute('data-tab');
    bar.querySelectorAll('[role="tab"]').forEach(function (b) { var on = b === btn; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; });
    Array.prototype.forEach.call(pg.children, function (p) { if (p.classList.contains('an-ppanel')) p.hidden = p.getAttribute('data-tab') !== t; });
    if (focus) try { btn.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
  }
  AN.on('ptab', function (el) { pageTab(el); });
  root.addEventListener('keydown', function (e) {
    var b = e.target && e.target.closest && e.target.closest('.an-ptabs [role="tab"]');
    if (!b) return;
    var all = Array.prototype.slice.call(b.parentNode.querySelectorAll('[role="tab"]')), i = all.indexOf(b), n = all.length;
    var j = e.key === 'ArrowRight' ? (i + 1) % n : e.key === 'ArrowLeft' ? (i + n - 1) % n : e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : -1;
    if (j < 0) return;
    e.preventDefault(); pageTab(all[j], true);
  });

  // 連結指到的東西不在（或代號格式不對）：照實說，不猜、不改開別的（深連結、帳號被刪掉之後點舊的頭像）
  // 代號：字串、去掉頭尾空白後 1～120 字、沒有空白和控制字元、沒有 < > " ' ` \（角色 id 是任意字串，所以不限英數）
  AN.cleanId = function (v) {
    if (typeof v !== 'string') return '';
    v = v.trim();
    return v && v.length <= 120 && !/[\s\u0000-\u001f\u007f<>"'`\\]/.test(v) ? v : '';
  };
  var GONE = {
    account: ['找不到這個帳號', '這個帳號不在你的 ANGEL.NET：可能已經刪除，或是另一個身分的連結（每個身分各自一份）。'],
    community: ['找不到這個社群', '這個社群不在你的 ANGEL.NET：可能已經不在了，或是另一個身分的連結（每個身分各自一份）。'],
    bad: ['這個連結打不開', '連結裡的代號不完整或格式不對，所以沒有去找。可以回到分頁裡找找看。']
  };
  AN.gone = function (kind) {
    var g = GONE[kind] || GONE.bad;
    return '<div class="an-state an-gone" data-gone="' + AN.esc(kind) + '">' + AN.svg(AN.IC.link) + '<h3>' + AN.esc(g[0]) + '</h3><p>' + AN.esc(g[1]) + '</p></div>';
  };

  // 確認框（刪除、封鎖這種收不回來的動作）
  AN.confirm = function (title, desc, yes, danger) {
    return new Promise(function (res) {
      var b = AN.panel({ title: title, body: '<p class="an-bio">' + AN.esc(desc) + '</p><div class="an-btns"><button type="button" class="an-btn ' + (danger ? 'danger' : '') + '" data-ok data-focus>' + AN.esc(yes) + '</button><button type="button" class="an-btn ghost" data-no>取消</button></div>' });
      var done = false, fin = function (v) { if (done) return; done = true; if (AN.sheetEl.contains(b)) closeSheet(); res(v); };
      b.querySelector('[data-ok]').addEventListener('click', function () { fin(true); });
      b.querySelector('[data-no]').addEventListener('click', function () { fin(false); });
      var obs = new MutationObserver(function () { if (!AN.sheetEl.contains(b)) { obs.disconnect(); fin(false); } });
      obs.observe(AN.sheetEl, { childList: true });
    });
  };
  // 說到很難受時：給專線（後端回 help）
  AN.help = function (list) {
    if (!list || !list.length) return;
    AN.panel({ title: '你不是一個人', body: '<p class="an-bio">你剛剛寫的內容聽起來很不好受。這則貼文會好好留著，但不會拿去給角色接話。如果現在很難熬，可以找真人聊聊：</p><ul class="an-help">' +
      list.map(function (r) { return '<li><span><b>' + AN.esc(r.name) + '</b><br><small class="an-hint">' + AN.esc(r.note || '') + '</small></span><a href="tel:' + AN.esc(String(r.phone).split(/[／/]/)[0]) + '">' + AN.esc(r.phone) + '</a></li>'; }).join('') + '</ul>' });
  };
})();
