/* ANGEL.NET 2 · 我的空間的「作品集」：你自己從相簿、畫室、筆記、我的 App 挑，最多 12 件，可以排序。
 * 後端（an:space.works）只記「哪一種、哪一個、第幾個」和誰看得到（private／friends／public，預設只有自己）；內容留在這台裝置原本的地方，
 * 這裡顯示時才去讀，所以原件改了、上鎖、刪掉都會跟著，也不會多一份。讀不到就照實說，不拿別的東西補。
 *   相簿：os/album-store.js（window.WarmthAlbum，私密相冊和最近刪除不讀）  畫室：IndexedDB lumina-art-studio 的 meta（只讀，沒有資料庫時不建）
 *   筆記：localStorage warmth.notes（上鎖、私密、刪掉的不讀）              我的 App：os/myapps.js（window.YWApps）
 * 由 os/angel/an-space.js 在真的有作品集、或你按「挑作品」時才載入。訪客預覽給什麼由後端的 visFor() 決定。角色的提示詞不讀這裡。 */
(function () {
  'use strict';
  var AN = window.AN, W = AN.W, esc = AN.esc, svg = AN.svg;
  if (AN.works) return;
  var IC = {
    photo: '<rect x="3.5" y="5" width="17" height="14" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M4 17l5-4.5 3.5 3 3-2.5L20 17"/>',
    paint: '<path d="M12 3.5a8.5 8.5 0 0 0 0 17c1.4 0 2-1 1.5-2-.6-1.2.2-2.5 1.6-2.5H17a3.5 3.5 0 0 0 3.5-3.5c0-5-3.8-9-8.5-9z"/><path d="M7.6 11h.01M10 7.6h.01M14.5 7.6h.01"/>',
    note: '<path d="M6 4.5h9l3.5 3.5v11a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1v-13.5a1 1 0 0 1 1-1z"/><path d="M8.5 11h7M8.5 14.5h5"/>',
    app: '<rect x="4" y="4" width="7" height="7" rx="2"/><rect x="13" y="4" width="7" height="7" rx="2"/><rect x="4" y="13" width="7" height="7" rx="2"/><path d="M16.5 13.5v6M13.5 16.5h6"/>',
    up: '<path d="M12 18.5v-13M6.5 11L12 5.5l5.5 5.5"/>', down: '<path d="M12 5.5v13M6.5 13l5.5 5.5 5.5-5.5"/>', check: '<path d="M6 12.5l4 4 8-9"/>'
  };
  var KIND = {
    photo: { t: '相簿', one: '照片', none: '相簿裡還沒有可以放的照片', d: '私密相冊、影片和最近刪除的不會列在這裡。', go: 'Album.html', open: '在相簿打開' },
    paint: { t: '畫室', one: '畫作', none: '畫室裡還沒有作品', d: '到流光畫室畫一張，存好就會出現在這裡。', go: 'Paint.html', open: '在畫室打開' },
    note: { t: '筆記', one: '筆記', none: '沒有可以放的筆記', d: '上鎖和私密的筆記不會列在這裡。', go: 'Notes.dc.html', open: '在筆記打開' },
    app: { t: '我的 App', one: '小程式', none: '還沒有自己做的 App', d: '到應用中心做一個，做好就會出現在這裡。', go: 'Market.html#make', open: '打開這個 App' }
  };
  var ORDER = ['photo', 'paint', 'note', 'app'], PAGE = 60;
  var VIS_WHO = { private: '只有你自己看得到。', friends: '和你互相追蹤的帳號看得到。', public: '每個 ANGEL.NET 帳號都看得到。' };

  // ---------- 讀四個地方（只讀） ----------
  var waits = {};
  function script(src, ready) {
    if (ready()) return Promise.resolve();
    return waits[src] = waits[src] || new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = src;
      s.onload = function () { if (ready()) res(); else rej(new Error('讀取程式沒有載入')); };
      s.onerror = function () { s.remove(); delete waits[src]; rej(new Error('讀取程式沒有載入，連上網路再試一次')); };
      document.head.appendChild(s);
    });
  }
  function md(t) { var d = new Date(+t || 0); return +t ? d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() : ''; }
  function one(t, n) { return Array.from(String(t || '').replace(/\s+/g, ' ').trim()).slice(0, n).join(''); }
  function read(key) { var t = localStorage.getItem(key); return t == null ? null : JSON.parse(t); }
  function img(u) { return typeof u === 'string' && /^(data:image\/(png|jpe?g|webp|gif|avif);base64,|blob:)/i.test(u) ? u : ''; }

  function photos() {
    return script('album-store.js', function () { return !!window.WarmthAlbum; }).then(function () { return window.WarmthAlbum.all(); }).then(function (all) {
      return all.filter(function (p) { return p && p.id && !p.del && !p.video; }).map(function (p) {
        return { k: 'photo', id: p.id, title: one(p.note, 24) || md(p.at) + ' 的照片', at: p.at, ai: !!p.ai, shut: !!p.priv, col: p.col, raw: !!p.raw, thumb: function () { return window.WarmthAlbum.url(p.id, 't'); }, full: function () { return window.WarmthAlbum.url(p.id, 'f'); } };
      }).sort(function (a, b) { return b.at - a.at; });
    });
  }
  // 畫室：只開現成的資料庫；沒有就當作沒有作品，不留一個空的
  function paints() {
    return new Promise(function (res, rej) {
      var q, made = false;
      try { q = indexedDB.open('lumina-art-studio'); } catch (e) { rej(new Error('這個瀏覽器讀不到畫室')); return; }
      q.onupgradeneeded = function () { made = true; try { q.transaction.abort(); } catch (e) { /* 略過 */ } };
      q.onblocked = function () { rej(new Error('畫室正在別的分頁使用，等一下再試')); };
      q.onerror = function () { if (made) res([]); else rej(new Error('暫時讀不到畫室')); };
      q.onsuccess = function () {
        var db = q.result, g;
        try { g = db.transaction('meta').objectStore('meta').getAll(); } catch (e) { db.close(); res([]); return; }
        g.onsuccess = function () { db.close(); res(g.result || []); };
        g.onerror = function () { db.close(); rej(new Error('暫時讀不到畫室')); };
      };
    }).then(function (all) {
      return all.filter(function (m) { return m && m.id && !m.trash; }).map(function (m) {
        var u = img(m.thumb), px = m.kind === 'pixel' || m.mode === 'pixel';
        return { k: 'paint', id: String(m.id), title: one(m.name, 30) || '沒有名字的畫', at: m.updated || m.created, px: px, noimg: !u, thumb: function () { return Promise.resolve(u); }, full: function () { return Promise.resolve(u); } };
      }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    });
  }
  function noteText(n) {
    return (Array.isArray(n.blocks) ? n.blocks : []).map(function (b) {
      if (!b || typeof b !== 'object') return '';
      if (b.t === 'table' && Array.isArray(b.rows)) return b.rows.map(function (r) { return Array.isArray(r) ? r.filter(Boolean).join('　') : ''; }).filter(Boolean).join('\n');
      if (/^(img|link|mus|div|file|voice|video)$/.test(b.t)) return '';
      return [b.v, b.t === 'toggle' ? b.body : ''].filter(function (x) { return typeof x === 'string' && x.trim(); }).join('\n');
    }).filter(Boolean).join('\n');
  }
  function notes() {
    return new Promise(function (res) {
      var d; try { d = read('warmth.notes'); } catch (e) { throw new Error('筆記的資料讀不懂，先到筆記打開一次'); }
      if (d == null) { res([]); return; }
      if (d.v !== 2 || !Array.isArray(d.notes)) throw new Error('筆記的資料要先在筆記打開一次');
      res(d.notes.filter(function (n) { return n && n.id && !n.del; }).map(function (n) {
        var shut = !!(n.lock || n.private || n.hidden), t = shut ? '' : noteText(n);
        return { k: 'note', id: String(n.id), title: shut ? '上鎖的筆記' : one(n.title, 40) || one(t, 18) || '沒有標題的筆記', at: +n.at || +n.made || 0, shut: shut, text: t };
      }).sort(function (a, b) { return b.at - a.at; }));
    });
  }
  function apps() {
    return script('myapps.js', function () { return !!window.YWApps; }).then(function () {
      return window.YWApps.list().map(function (m) {
        return { k: 'app', id: m.id, title: one(m.name, 24) || '沒有名字的 App', at: +m.at || +m.made || 0, text: one(m.desc, 200), png: img(m.icon), emoji: Array.from(String(m.emoji || ''))[0] ? String(m.emoji).slice(0, 8) : '', color: /^#[0-9a-f]{6}$/i.test(m.color || '') ? m.color : '#8FB8FF' };
      });
    });
  }
  var READ = { photo: photos, paint: paints, note: notes, app: apps };
  var OKID = /^[A-Za-z0-9_.:-]{1,80}$/;   // 和後端的 PIN_ID 一樣：代號對不上的不列（存不進去）
  function load(k) { return READ[k]().then(function (l) { return l.filter(function (x) { return OKID.test(x.id); }); }); }
  /** 照存的順序找回原件：{ item, x } 找到、{ item, gone } 不在這台裝置、{ item, err } 這次讀不到 */
  function resolve(items) {
    var need = {}, got = {};
    items.forEach(function (i) { if (READ[i.k]) need[i.k] = 1; });
    return Promise.all(Object.keys(need).map(function (k) {
      return load(k).then(function (l) { got[k] = {}; l.forEach(function (x) { got[k][x.id] = x; }); }, function (e) { got[k] = { __err: (e && e.message) || '暫時讀不到' }; });
    })).then(function () {
      return items.map(function (i) {
        var g = got[i.k] || {}, x = g.__err ? null : g[i.id];
        return x ? { item: i, x: x } : { item: i, gone: !g.__err, err: g.__err || '' };
      });
    });
  }

  // ---------- 一件作品的樣子 ----------
  function face(x) {   // 圖先放位置，讀到才換上（picture()）
    if (x.shut) return '<span class="an-wk-shut">' + svg(AN.IC.lock) + '</span>';
    if (x.k === 'note') return '<span class="an-wk-note"><b>' + esc(x.title) + '</b><span>' + esc(one(x.text, 160)) + '</span></span>';
    if (x.k === 'app') return '<span class="an-wk-app" style="--c:' + esc(x.color) + '">' + (x.png ? '<img alt="" src="' + esc(x.png) + '">' : '<i aria-hidden="true">' + (x.emoji ? esc(x.emoji) : svg(IC.app)) + '</i>') + '</span>';
    return '<span class="an-wk-pic' + (x.k === 'paint' ? ' art' : '') + (x.px ? ' px' : '') + '" data-pic>' + svg(IC[x.k]) + '</span>';
  }
  function picture(el, x) {
    var p = el && el.querySelector('[data-pic]');
    if (!p || !x.thumb) return;
    x.thumb().then(function (u) {
      if (!p.isConnected) return;
      if (!u) { p.classList.add('no'); return; }
      var im = new Image(); im.alt = ''; im.decoding = 'async'; im.draggable = false;
      im.onload = function () { if (p.isConnected) { p.innerHTML = ''; p.appendChild(im); } };
      im.onerror = function () { p.classList.add('no'); };
      im.src = u;
    }).catch(function () { p.classList.add('no'); });
  }
  function tile(r, i) {
    var k = KIND[r.item.k], x = r.x;
    if (!x) return '<div class="an-wk-t gone"><span>' + svg(IC[r.item.k]) + '<b>' + esc(k.one) + '</b><small>' + (r.gone ? '原件不在這台裝置，或已經移除' : '這次讀不到') + '</small></span></div>';
    if (x.shut) return '<div class="an-wk-t gone"><span>' + svg(AN.IC.lock) + '<b>' + esc(k.one) + '</b><small>原件上鎖了，內容不顯示</small></span></div>';
    return '<button type="button" class="an-wk-t k-' + x.k + '" data-w="' + i + '" aria-label="' + esc(k.one + '「' + x.title + '」' + (x.ai ? '，AI 生成' : '')) + '">' + face(x) +
      (x.ai ? '<em class="an-wk-ai">AI 生成</em>' : '') + (x.k === 'note' ? '' : '<span class="an-wk-cap"><b>' + esc(x.title) + '</b></span>') + '</button>';
  }
  // 張數不同、排法不同，最後一列都不缺角：3 的倍數＝第一件最大；多 1 件＝第一件橫幅；多 2 件＝前兩件各半
  function shape(n) { return n === 1 ? 'one' : n % 3 === 0 ? 'feat' : n % 3 === 1 ? 'wide' : 'duo'; }

  /** 把作品畫進 box。o.preview＝訪客預覽：這台裝置讀不到、上鎖的不放，只說幾件 */
  function mount(box, items, o) {
    o = o || {};
    var no = box.__no = (box.__no || 0) + 1;
    return resolve(items).then(function (rows) {
      if (!box.isConnected || no !== box.__no) return;
      var show = o.preview ? rows.filter(function (r) { return r.x && !r.x.shut; }) : rows, off = rows.length - show.length;
      box.innerHTML = (show.length ? '<div class="an-wk ' + shape(show.length) + '">' + show.map(tile).join('') + '</div>' : '') +
        (off ? '<p class="an-hint">有 ' + off + ' 件的原件不在這台裝置、已經移除或上鎖了，預覽沒有放。</p>' : '');
      box.removeAttribute('aria-busy');
      box.querySelectorAll('[data-w]').forEach(function (b) {
        var x = show[+b.getAttribute('data-w')].x;
        picture(b, x);
        b.addEventListener('click', function () { detail(x, o); });
      });
    });
  }

  function openOrigin(x) {
    var k = KIND[x.k], to = k.go;
    if (!W.go) { AN.toast('從餘溫的「聊天」打開 ANGEL.NET，才能跳過去'); return; }
    if (x.k === 'photo') to = 'Album.html#photo=' + encodeURIComponent(x.id);
    else if (x.k === 'paint') to = 'Paint.html#work=' + encodeURIComponent(x.id);
    else if (x.k === 'app') to = 'MyApp.html#' + encodeURIComponent(x.id);
    else try { sessionStorage.setItem('warmth.notes.open', JSON.stringify({ id: x.id, at: Date.now() })); } catch (e) { /* 仍可從清單開啟 */ }
    W.go(to);
  }
  function detail(x, o) {
    var k = KIND[x.k], body = AN.panel({ title: x.title, key: 'space-work', body:
      (x.k === 'note' ? '<div class="an-wk-read">' + esc(x.text || '這則筆記沒有文字。') + '</div>'
        : x.k === 'app' ? '<div class="an-wk-big app">' + face(x) + '</div>' + (x.text ? '<p class="an-bio">' + esc(x.text) + '</p>' : '')
          : '<div class="an-wk-big">' + face(x) + '</div>') +
      '<p class="an-hint">' + esc(k.t) + (md(x.at) ? ' · ' + md(x.at) : '') + (x.ai ? ' · AI 生成' : '') + '</p>' +
      (o && o.preview ? '' : '<div class="an-btns"><button type="button" class="an-btn ghost sm an-sp-b" data-go>' + esc(k.open) + '</button></div>') });
    var pic = body.querySelector('.an-wk-big');
    if (pic && x.full) picture(pic, { k: x.k, thumb: function () { return x.full().then(function (u) { return u || x.thumb(); }); } });
    var go = body.querySelector('[data-go]');
    if (go) go.addEventListener('click', function () { openOrigin(x); });
  }

  // ---------- 挑作品、排順序、誰看得到 ----------
  // o：{ space, max, save(works) → Promise, done() }；按「儲存」才寫，關掉就不變
  function edit(o) {
    var st = { vis: o.space.works.vis, items: o.space.works.items.slice() }, max = o.max, rows = null, sending = false, start = JSON.stringify(st);
    var body = AN.panel({ title: '作品集', key: 'space-works', body:
      '<p class="an-hint">從你的相簿、畫室、筆記和 App 挑，最多 ' + max + ' 件。這裡只記你挑了哪幾件，原件留在原本的地方。</p>' +
      '<div class="an-wk-add" role="group" aria-label="從哪裡挑">' + ORDER.map(function (k) { return '<button type="button" data-add="' + k + '">' + svg(IC[k]) + '<span>' + KIND[k].t + '</span></button>'; }).join('') + '</div>' +
      '<div class="an-sec an-wk-sec"><h2>你挑的</h2><small data-n></small></div><ol class="an-rows an-wk-list" data-list></ol>' +
      '<div class="an-field"><span id="an-wk-vl">誰看得到</span><div class="an-seg an-wk-seg" role="radiogroup" aria-labelledby="an-wk-vl">' +
      ['private', 'friends', 'public'].map(function (v) { return '<button type="button" role="radio" data-vis="' + v + '">' + esc(AN.VIS[v]) + '</button>'; }).join('') + '</div>' +
      '<p class="an-hint" data-vh></p></div>' +
      '<p class="an-sp-err" data-err role="alert" hidden></p>' +
      '<div class="an-btns an-wk-save"><button type="button" class="an-btn wide an-sp-b" data-save>儲存</button></div>' });
    var ol = body.querySelector('[data-list]'), err = body.querySelector('[data-err]'), save = body.querySelector('[data-save]');
    function key(i) { return i.k + ' ' + i.id; }
    function paint(focus) {
      body.querySelector('[data-n]').textContent = st.items.length + ' / ' + max;
      body.querySelectorAll('[data-vis]').forEach(function (b) { var on = b.getAttribute('data-vis') === st.vis; b.setAttribute('aria-checked', String(on)); b.setAttribute('aria-pressed', String(on)); b.tabIndex = on ? 0 : -1; });
      body.querySelector('[data-vh]').textContent = VIS_WHO[st.vis] + '角色和你聊天時不會讀到這裡的內容。';
      save.disabled = sending || JSON.stringify(st) === start; save.textContent = sending ? '儲存中…' : '儲存';
      if (!st.items.length) ol.innerHTML = '<li class="an-wk-none">還沒有挑。從上面選一個地方開始。</li>';
      else ol.innerHTML = st.items.map(function (it, i) {
        var r = rows && rows[key(it)], x = r && r.x, t = x ? x.title : !rows ? '讀取中…' : '找不到的' + KIND[it.k].one;
        var sub = KIND[it.k].t + (r && !x ? ' · ' + (r.gone ? '原件不在這台裝置，或已經移除' : r.err) : x && x.shut ? ' · 上鎖了，內容不顯示' : x && x.ai ? ' · AI 生成' : '');
        return '<li class="an-row an-wk-row"><span class="an-wk-mini" data-m="' + i + '" aria-hidden="true">' + (x ? face(x) : svg(IC[it.k])) + '</span><span class="an-rm"><b>' + esc(t) + '</b><small>' + esc(sub) + '</small></span>' +
          '<button type="button" class="an-ic" data-mv="-1" data-i="' + i + '" aria-label="把「' + esc(t) + '」往前移"' + (i ? '' : ' disabled') + '>' + svg(IC.up) + '</button>' +
          '<button type="button" class="an-ic" data-mv="1" data-i="' + i + '" aria-label="把「' + esc(t) + '」往後移"' + (i < st.items.length - 1 ? '' : ' disabled') + '>' + svg(IC.down) + '</button>' +
          '<button type="button" class="an-ic" data-rm="' + i + '" aria-label="拿掉「' + esc(t) + '」">' + svg(AN.IC.close) + '</button></li>';
      }).join('');
      ol.querySelectorAll('[data-m]').forEach(function (m) { var r = rows && rows[key(st.items[+m.getAttribute('data-m')])]; if (r && r.x) picture(m, r.x); });
      if (focus) { var f = ol.querySelector(focus); if (f && f.disabled) f = f.parentNode.querySelector('[data-mv]:not([disabled])') || f; if (!f) f = body.querySelector('[data-add]'); try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }
    }
    function lookup() {
      return resolve(st.items).then(function (l) { rows = {}; l.forEach(function (r) { rows[key(r.item)] = r; }); if (body.isConnected || AN.sheetOpen()) paint(); });
    }
    ol.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b || b.disabled || sending) return;
      err.hidden = true;
      if (b.hasAttribute('data-rm')) { var k = +b.getAttribute('data-rm'); st.items.splice(k, 1); paint('[data-rm="' + Math.min(k, st.items.length - 1) + '"]'); return; }
      var i = +b.getAttribute('data-i'), d = +b.getAttribute('data-mv'), j = i + d;
      if (j < 0 || j >= st.items.length) return;
      var t = st.items[i]; st.items[i] = st.items[j]; st.items[j] = t;
      paint('[data-mv="' + d + '"][data-i="' + j + '"]');
    });
    body.querySelectorAll('[data-add]').forEach(function (b) {
      b.addEventListener('click', function () { if (!sending) pick(b.getAttribute('data-add'), st, max, function () { err.hidden = true; paint(); lookup(); }); });
    });
    var seg = body.querySelector('.an-wk-seg');
    seg.addEventListener('click', function (e) { var b = e.target.closest('[data-vis]'); if (b && !sending) { st.vis = b.getAttribute('data-vis'); err.hidden = true; paint(); } });
    seg.addEventListener('keydown', function (e) {
      var d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? 2 : 0;
      if (!d) return;
      var all = Array.prototype.slice.call(seg.children), n = all[(all.indexOf(document.activeElement) + d) % 3];
      e.preventDefault(); n.focus(); n.click();
    });
    save.addEventListener('click', function () {
      if (save.disabled) return;
      sending = true; err.hidden = true; paint();
      o.save({ vis: st.vis, items: st.items }).then(function () {
        sending = false;
        if (body.isConnected) AN.closeSheet();
        AN.toast('作品集已更新');
        o.done();
      }).catch(function (e) {
        sending = false;
        if (!body.isConnected) { AN.toast('沒有儲存：' + AN.why(e)); return; }
        paint();
        err.textContent = '沒有儲存：' + AN.why(e) + (e && e.status === 409 ? '這裡挑的還在，再按一次「儲存」會用這裡的。' : ''); err.hidden = false;
      });
    });
    paint();
    if (st.items.length) lookup(); else rows = {};
  }

  function pick(k, st, max, done) {
    var K = KIND[k], list = [], shown = PAGE, q = '', wasKey = JSON.stringify(st.items);
    var body = AN.panel({ title: '從' + K.t + '挑', key: 'space-works-pick', body: AN.skel(2) });
    // 關掉這一層（返回、下拉、按完成）都算挑好：回到上一層才按「儲存」
    var obs = new MutationObserver(function () { if (!AN.sheetEl.contains(body)) { obs.disconnect(); if (JSON.stringify(st.items) !== wasKey) done(); } });
    obs.observe(AN.sheetEl, { childList: true });
    function at(id) { for (var i = 0; i < st.items.length; i++) if (st.items[i].k === k && st.items[i].id === id) return i; return -1; }
    function match() { var s = q.trim().toLowerCase(); return s ? list.filter(function (x) { return (x.title + ' ' + (x.text || '')).toLowerCase().indexOf(s) >= 0; }) : list; }
    function count() { return '已選 ' + st.items.length + ' / ' + max; }
    function opt(x) {
      var i = at(x.id), on = i >= 0;
      return '<button type="button" role="checkbox" aria-checked="' + on + '" class="an-wk-o k-' + k + '" data-id="' + esc(x.id) + '" aria-label="' + esc(x.title + (x.ai ? '，AI 生成' : '')) + '">' + face(x) + (x.ai ? '<em class="an-wk-ai">AI 生成</em>' : '') +
        (k === 'note' ? '' : '<span class="an-wk-cap"><b>' + esc(x.title) + '</b></span>') + '<i class="an-wk-ck" aria-hidden="true">' + svg(IC.check) + '</i></button>';
    }
    function grid() {
      var m = match(), g = body.querySelector('[data-grid]');
      g.innerHTML = m.slice(0, shown).map(opt).join('');
      g.querySelectorAll('[data-id]').forEach(function (b) { picture(b, m.filter(function (x) { return x.id === b.getAttribute('data-id'); })[0] || {}); });
      body.querySelector('[data-more]').hidden = m.length <= shown;
      body.querySelector('[data-zero]').hidden = !!m.length;
    }
    load(k).then(function (l) {
      if (!body.isConnected) return;
      list = l.filter(function (x) { return !x.shut; });
      if (!list.length) {
        body.innerHTML = AN.empty(K.none, K.d, W.go ? '<button type="button" class="an-btn ghost sm an-sp-b" data-goto>去' + (k === 'app' ? '應用中心' : K.t) + '</button>' : '');
        var g = body.querySelector('[data-goto]'); if (g) g.addEventListener('click', function () { W.go(K.go); });
        return;
      }
      body.innerHTML = '<p class="an-hint">' + esc(K.d) + '</p>' + (list.length > 12 ? '<input type="search" class="an-wk-q" data-q placeholder="找標題或內容" aria-label="找' + esc(K.one) + '">' : '') +
        '<div class="an-wk-grid" role="group" aria-label="' + esc(K.t) + '" data-grid></div><p class="an-hint" data-zero hidden>沒有符合的。</p>' +
        '<button type="button" class="an-btn ghost sm an-sp-b an-more" data-more>載入更多</button>' +
        '<div class="an-wk-bar"><span role="status" data-c>' + count() + '</span><button type="button" class="an-btn an-sp-b" data-ok>完成</button></div>';
      grid();
      var c = body.querySelector('[data-c]'), qi = body.querySelector('[data-q]');
      if (qi) qi.addEventListener('input', function () { q = qi.value; shown = PAGE; grid(); });
      body.querySelector('[data-more]').addEventListener('click', function () { shown += PAGE; grid(); });
      body.querySelector('[data-ok]').addEventListener('click', function () { AN.closeSheet(); });
      body.querySelector('[data-grid]').addEventListener('click', function (e) {
        var b = e.target.closest('[data-id]'); if (!b) return;
        var id = b.getAttribute('data-id'), i = at(id);
        if (i >= 0) st.items.splice(i, 1);
        else if (st.items.length >= max) { c.textContent = '最多 ' + max + ' 件，先取消一件'; c.classList.add('bad'); return; }
        else st.items.push({ k: k, id: id });
        b.setAttribute('aria-checked', String(i < 0)); c.textContent = count(); c.classList.remove('bad');
      });
    }).catch(function (e) {
      if (!body.isConnected) return;
      body.innerHTML = AN.empty('讀不到' + K.t, (e && e.message) || '等一下再試');
    });
  }

  AN.works = { mount: mount, edit: edit, read: load, KIND: KIND };
})();
