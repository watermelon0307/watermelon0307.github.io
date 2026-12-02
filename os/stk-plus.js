/* 聊天室表情包加強（WARMTH OS · 聊天）
   - 「我的」：自己上傳的表情包（可以一次選很多張），存在這台裝置的資料庫（跟聊天記錄一起，也會寫進「備份到檔案」），
     上傳時縮成 320px（GIF 1.5MB 以內保留動畫）
   - 角色會用：上傳的表情包＋內建表情包都放進角色的表情包庫（共用給所有角色），TA 聊天時看語意挑一張丟給你
   - 整理：改名字、寫「什麼時候用」、讓某張 TA 不用、刪除；沒名字的可以讓 AI 看圖幫忙取名
   - 讀圖上的字（OCR，ocr.js）：讀字設定是「需要時」或「每張都讀」、而且有後端或金鑰的話，上傳完自動讀；讀到的字當名字，角色就知道每張在說什麼
   - 上傳前用最上層的 os/see.js（WarmthSee.prep）轉檔：保留透明、拿掉 EXIF、認得 HEIC（解不開時講真話）
   - 角色多常主動丟表情包：不丟／很少／剛好／常常（後端 stickers_freq）
   需要 adapters.js 的真資料（inst.__live）。 */
(function () {
  'use strict';
  var W = window.WOS;
  if (!W || window.__stkPlus) return;
  window.__stkPlus = true;

  W.adapt('Main', function (inst) {
    if (!inst || typeof inst.stkPanelVals !== 'function' || inst.__stkp) return;
    var root = W.root();
    if (!root) return;
    inst.__stkp = true;
    var host = W.host;
    var LS = null;
    try { LS = window.localStorage; } catch (e) { LS = null; }
    var REDUCE = false;
    try { REDUCE = matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (e) { REDUCE = false; }
    function esc(x) { return String(x == null ? '' : x).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
    function cssURL(u) { return 'url("' + String(u || '').replace(/["\\\n\r]/g, function (c) { return encodeURIComponent(c); }) + '")'; }
    function live() { return inst.__live || null; }
    function refresh() { try { inst.setState({}); } catch (e) { /* 略過 */ } }
    function flash(t) { if (typeof inst.flash === 'function') inst.flash(t); else W.toast(t); }
    function lsGet(k, d) { try { var v = JSON.parse(LS.getItem(k) || 'null'); return v == null ? d : v; } catch (e) { return d; } }
    function lsSet(k, v) { try { LS.setItem(k, JSON.stringify(v)); } catch (e) { /* 略過 */ } }
    function anyChar() { var L = live(); if (!L || !L.charOf) return null; var ks = Object.keys(L.charOf); for (var i = 0; i < ks.length; i++) { var c = L.charOf[ks[i]]; if (c && c.id) return c.id; } return null; }
    function convOf(who) { var L = live(); return L && L.convOf ? L.convOf[who] || null : null; }
    var BUILTIN = /\/assets\/stk\/(s\d{3})\.webp(\?|$)/;
    var TOP = null;
    try { TOP = window.top && window.top.FormData ? window.top : window; } catch (e) { TOP = window; }

    // ---------- 圖片：/uploads/ 在外殼的記憶體裡，要先拿回來變成 blob 網址 ----------
    var media = {};
    function mediaURL(src) {
      src = String(src || '');
      if (!/^\/uploads\//.test(src)) return src;
      var e = media[src];
      if (e) return e.url;
      media[src] = { url: '' };
      Promise.resolve(host && host.fetch ? host.fetch(src) : fetch(src)).then(function (r) { if (!r || !r.ok) throw new Error('HTTP'); return r.blob(); })
        .then(function (b) { media[src] = { url: URL.createObjectURL(b) }; bump(); }, function () { media[src] = { url: '', err: true }; });
      return '';
    }
    var bumpT = 0;
    function bump() { if (bumpT) return; bumpT = setTimeout(function () { bumpT = 0; refresh(); paintMgr(); }, 60); }

    // ---------- 表情包庫（後端 stickers_ai；共用的 character_id 是空的） ----------
    var lib = { mine: [], builtin: {}, off: {}, loaded: false, limit: 0 }, loading = null;
    function load(force) {
      if (loading && !force) return loading;
      var cid = anyChar();
      if (!cid) return Promise.resolve(lib);
      loading = Promise.all([
        W.api('/api/characters/' + encodeURIComponent(cid) + '/stickers'),
        W.api('/api/stickers/off').catch(function () { return []; })
      ]).then(function (r) {
        var d = r[0] || {}, all = (d.shared || []).concat(d.own || []), mine = [], bi = {};
        all.forEach(function (s) { var m = BUILTIN.exec(s.url || ''); if (m) bi[m[1]] = s; else mine.push(s); });
        var off = {}; (r[1] || []).forEach(function (id) { off[id] = 1; });
        var rec = lsGet('warmth.stk.mine.rec', []);
        mine.sort(function (a, b) { var ia = rec.indexOf(a.id), ib = rec.indexOf(b.id); if (ia >= 0 || ib >= 0) return (ia < 0 ? 1e9 : ia) - (ib < 0 ? 1e9 : ib); return 0; });
        lib = { mine: mine, builtin: bi, off: off, loaded: true, limit: d.limit || 0 };
        bump();
        return lib;
      }).catch(function () { return lib; }).then(function (x) { loading = null; return x; });
      return loading;
    }

    // 內建表情包也放進角色的表情包庫（照「管理」裡的設定：停用的不放、改過名字的用新名字），角色才會用
    var syncing = false;
    function syncBuiltin() {
      if (syncing || typeof inst.stkAll !== 'function') return;
      var cid = anyChar();
      if (!cid) return;
      syncing = true;
      load(true).then(function () {
        var want = {}, add = [], del = [], ren = [];
        inst.stkAll().forEach(function (st) { if (!st.x) want[st.id] = st; });
        Object.keys(lib.builtin).forEach(function (sid) {
          var have = lib.builtin[sid], st = want[sid];
          if (!st) del.push(have.id);
          else if (have.name !== st.n.slice(0, 16)) ren.push([have.id, st]);
        });
        Object.keys(want).forEach(function (sid) {
          if (lib.builtin[sid]) return;
          var st = want[sid], url = new URL(st.u, location.href).href;
          add.push(st.n.replace(/[|｜\[\]=]/g, ' ').slice(0, 16) + '|' + st.t.join('、').slice(0, 40) + ' ' + url);
        });
        var jobs = [];
        if (add.length) jobs.push(W.api('/api/stickers/import', { body: { characterId: cid, shared: true, text: add.join('\n') } }).catch(function () { return null; }));
        del.forEach(function (id) { jobs.push(W.api('/api/stickers/' + encodeURIComponent(id), { method: 'DELETE' }).catch(function () { return null; })); });
        ren.forEach(function (x) { jobs.push(W.api('/api/stickers/' + encodeURIComponent(x[0]) + '/edit', { method: 'PUT', body: { name: x[1].n, meaning: x[1].t.join('、') } }).catch(function () { return null; })); });
        return Promise.all(jobs).then(function () { if (jobs.length) return load(true); });
      }).then(function () { syncing = false; }, function () { syncing = false; });
    }
    // 「管理」裡改了內建表情的設定：晚一點同步一次
    var origSet = inst.stkSet, syncT = 0;
    if (typeof origSet === 'function') inst.stkSet = function () { var r = origSet.apply(this, arguments); clearTimeout(syncT); syncT = setTimeout(syncBuiltin, 1500); return r; };
    function whenLive(fn, n) { if (anyChar()) fn(); else if ((n || 0) < 60) setTimeout(function () { whenLive(fn, (n || 0) + 1); }, 500); }
    whenLive(function () { load(); setTimeout(syncBuiltin, 1200); });

    // ---------- 傳出去 ----------
    function sendMine(st) {
      var s0 = inst.state, who = s0.who;
      if (!st || s0.view !== 'chat') return;
      inst.setState({ replyTo: null, stkDet: null });
      inst.push(who, [{ from: 'me', type: 'stk', stkUrl: st.url, stkName: st.name, stkMean: st.meaning || '' }]);
      var rec = lsGet('warmth.stk.mine.rec', []).filter(function (x) { return x !== st.id; });
      rec.unshift(st.id); lsSet('warmth.stk.mine.rec', rec.slice(0, 60));
      var conv = convOf(who);
      if (!conv) return;
      var ot = ocrOf(st.id), body = { type: 'sticker', sticker: st.name + (st.meaning ? '（' + st.meaning + '）' : ''), url: st.url, name: st.name, meaning: st.meaning || '' };
      if (ot && (st.name + (st.meaning || '')).indexOf(ot.slice(0, 12)) < 0) body.ocr = ot;
      W.api('/api/conversations/' + encodeURIComponent(conv.id) + '/action', { body: body }).catch(function () {});
    }

    // ---------- 表情包面板：多一個「我的」分頁（第一格上傳、第二格整理） ----------
    var ICON = function (d, c1, c2) {
      return cssURL('data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 56 56"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="' + c1 + '"/><stop offset="1" stop-color="' + c2 + '"/></linearGradient></defs><rect x="3" y="3" width="50" height="50" rx="16" fill="url(#g)" opacity=".24"/><rect x="3.5" y="3.5" width="49" height="49" rx="15.5" fill="none" stroke="' + c1 + '" stroke-opacity=".7" stroke-dasharray="5 4"/><path d="' + d + '" fill="none" stroke="' + c1 + '" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>'));
    };
    var PLUS = ICON('M28 18v20M18 28h20', '#FF9FCF', '#9D8CFF'), TIDY = ICON('M18 21h20M18 28h20M18 35h12', '#9FCAFF', '#7FE3BD');
    var lpT = 0, lpHit = false;
    function cellOf(st) {
      var u = mediaURL(st.url);
      return {
        id: st.id, bp: 'center', bi: u ? cssURL(u) : 'none', bs: 'contain',
        aria: '傳送表情：' + st.name + (st.meaning ? '（' + st.meaning + '）' : '') + '，長按可以整理',
        go: function () { if (lpHit) { lpHit = false; return; } sendMine(st); },
        down: function () { clearTimeout(lpT); lpHit = false; lpT = setTimeout(function () { lpHit = true; editSheet(st); }, 480); },
        up: function () { clearTimeout(lpT); }
      };
    }
    var origPanel = inst.stkPanelVals;
    inst.stkPanelVals = function () {
      var v = origPanel.apply(this, arguments);
      if (!v || !v.on) return v;
      var s = inst.state, tab = s.stkTab || 'all', q = (s.stkQ || '').trim().toLowerCase();
      if (!lib.loaded) load();
      v.items = (v.items || []).map(function (it) { return Object.assign({ bi: '', bs: '' }, it); });
      var tabs = (v.tabs || []).slice(), at = Math.min(2, tabs.length);
      tabs.splice(at, 0, { n: '我的' + (lib.mine.length ? ' ' + lib.mine.length : ''), on: String(!q && tab === 'mine'), go: function () { inst.setState({ stkTab: 'mine', stkQ: '' }); } });
      v.tabs = tabs;
      if (q) {
        var hit = lib.mine.filter(function (st) { return (st.name + ' ' + (st.meaning || '')).toLowerCase().indexOf(q) >= 0; });
        if (hit.length) { v.items = hit.map(cellOf).concat(v.items); v.empty = false; }
      } else if (tab === 'mine') {
        v.items = [
          { id: 'up', bp: 'center', bi: PLUS, bs: 'contain', aria: '上傳表情包（可以一次選很多張）', go: pick, down: function () {}, up: function () {} },
          { id: 'tidy', bp: 'center', bi: TIDY, bs: 'contain', aria: '整理我的表情包', go: openMgr, down: function () {}, up: function () {} }
        ].concat(lib.mine.map(cellOf));
        v.empty = false;
        if (!lib.mine.length) { v.empty = true; v.emptyT = lib.loaded ? '還沒有自己的表情包：點「＋」一次選很多張上傳，會一直留在這台裝置，角色也會拿來用' : '讀取中…'; }
      }
      return v;
    };

    // ---------- 上傳（一次很多張） ----------
    function pick() {
      var inp = document.createElement('input');
      inp.type = 'file'; inp.accept = 'image/*'; inp.multiple = true; inp.style.display = 'none';
      inp.addEventListener('change', function () { var f = Array.prototype.slice.call(inp.files || []); inp.remove(); if (f.length) uploadMany(f); });
      document.body.appendChild(inp);
      inp.click();
    }
    function seeLib() {
      var T = window;
      try { if (window.top && window.top.document) T = window.top; } catch (e) { T = window; }
      if (T.WarmthSee) return Promise.resolve(T.WarmthSee);
      if (T.__wsLoad) return T.__wsLoad;
      T.__wsLoad = new Promise(function (res) {
        try {
          var s = T.document.createElement('script');
          s.src = new URL('see.js', location.href).href;
          s.onload = function () { res(T.WarmthSee || null); };
          s.onerror = function () { T.__wsLoad = null; res(null); };
          T.document.head.appendChild(s);
        } catch (e) { T.__wsLoad = null; res(null); }
      });
      return T.__wsLoad;
    }
    function prep(file) {
      return seeLib().then(function (S) {
        if (!S) return prep0(file);
        return S.prep(file, { purpose: 'sticker' }).then(function (r) { if (!r.ok) throw new Error(r.text); return { blob: r.blob, ext: r.ext }; });
      });
    }
    function prep0(file) {   // 載不到 os/see.js 時的舊做法
      if (/gif/i.test(file.type) && file.size <= 1.5 * 1024 * 1024) return Promise.resolve({ blob: file, ext: 'gif' });
      return new Promise(function (res, rej) {
        var url = URL.createObjectURL(file), im = new Image();
        im.onload = function () {
          try {
            var max = 320, k = Math.min(1, max / Math.max(im.naturalWidth || 1, im.naturalHeight || 1));
            var c = document.createElement('canvas');
            c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k));
            var g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height);
            URL.revokeObjectURL(url);
            var jpeg = /jpe?g/i.test(file.type);
            var done = function (b, ext) { if (b) res({ blob: b, ext: ext }); else rej(new Error('這張圖讀不出來')); };
            if (jpeg) { c.toBlob(function (b) { done(b, 'jpg'); }, 'image/jpeg', 0.88); return; }
            c.toBlob(function (b) {
              if (b && /webp/.test(b.type)) done(b, 'webp');
              else c.toBlob(function (b2) { done(b2, 'png'); }, 'image/png');
            }, 'image/webp', 0.86);
          } catch (e) { URL.revokeObjectURL(url); rej(e); }
        };
        im.onerror = function () { URL.revokeObjectURL(url); rej(new Error('讀不出來（HEIC 等格式請先轉成 JPG／PNG）')); };
        im.src = url;
      });
    }
    function upload(blob, ext) {
      var fd = new TOP.FormData();
      fd.append('file', blob, 'sticker.' + ext);
      return host.fetch('/api/upload', { method: 'POST', body: fd }).then(function (r) {
        return r.text().then(function (t) { var d = null; try { d = JSON.parse(t); } catch (e) { d = null; } if (!r.ok || !d || !d.url) throw new Error((d && d.error) || '上傳沒有成功'); return d.url; });
      });
    }
    var JUNK = /^(img|image|dsc|dcim|pxl|photo|pic|screenshot|screen ?shot|截圖|螢幕截圖|屏幕截图|微信图片|微信圖片|下載|download|file|未命名|untitled)[\W_]*[\w-]*$|^[\da-f_-]{6,}$|^\d[\d\W_]*$/i;
    function nameFrom(file, taken, n) {
      var b = String(file.name || '').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').replace(/[|｜\[\]=]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!b || JUNK.test(b)) b = '表情' + n;
      b = Array.from(b).slice(0, 14).join('');
      var nm = b, k = 2;
      while (taken[nm.toLowerCase()]) nm = Array.from(b).slice(0, 13).join('') + (k++);
      taken[nm.toLowerCase()] = 1;
      return nm;
    }
    var busy = false;
    function uploadMany(files) {
      if (busy) { flash('上一批還在上傳'); return; }
      var cid = anyChar();
      if (!cid) { flash('聊天還沒接上，稍等一下再試'); return; }
      busy = true;
      var total = files.length, done = 0, fail = [], added = [];
      var ov = progress('上傳表情包', '0 / ' + total);
      load(true).then(function () {
        var taken = {};
        lib.mine.concat(Object.keys(lib.builtin).map(function (k) { return lib.builtin[k]; })).forEach(function (s) { taken[String(s.name).toLowerCase()] = 1; });
        var seq = lib.mine.length;
        var step = function (i) {
          if (i >= files.length) return Promise.resolve();
          var f = files[i];
          return prep(f).then(function (p) { return upload(p.blob, p.ext); }).then(function (url) {
            var nm = nameFrom(f, taken, ++seq);
            return W.api('/api/characters/' + encodeURIComponent(cid) + '/stickers', { body: { name: nm, meaning: '', url: url, shared: true } });
          }).then(function (st) { if (st) added.push(st); }, function (e) { fail.push((f.name || '圖片') + '：' + (e && e.message ? e.message : '失敗')); })
            .then(function () { done++; ov.set(done + ' / ' + total, done / total); return step(i + 1); });
        };
        return step(0);
      }).then(function () {
        busy = false;
        return load(true);
      }).then(function () {
        inst.setState({ stkTab: 'mine', stkQ: '' });
        if (added.length && ocrReady() && window.WarmthOCR.auto && window.WarmthOCR.auto()) {   // 自動讀字預設關   // 有後端或 Google 金鑰：直接讀圖上的字（後端剛好不能用就照平常顯示「加入了幾張」）
          close(ov.el, function () { ocrMany(added.slice(), function (res) { if (res && res.soft) addedSheet(progress('加入表情包', '')); }, true); });
          return;
        }
        addedSheet(ov);
      }, function () { busy = false; });
      function addedSheet(ov) {
        var unnamed = added.filter(function (s) { return /^表情\d+$/.test(s.name); });
        ov.finish(
          '加入了 ' + added.length + ' 張' + (fail.length ? '，' + fail.length + ' 張沒成功' : ''),
          (fail.length ? '<p class="sp-fail">' + fail.slice(0, 4).map(esc).join('<br>') + (fail.length > 4 ? '<br>…' : '') + '</p>' : '') +
          '<p class="xp-note">已經存在這台裝置，角色聊天時也會挑來用。' + (unnamed.length ? '有 ' + unnamed.length + ' 張還沒有名字：可以讀圖上的字當名字（「AI 與語音 → 圖片文字辨識」架好後端最準），或讓 AI 看圖幫忙取名（會用到一點 AI 額度）。' : '') + '</p>',
          unnamed.length ? [['ocr', '讀圖上的字', function () { ocrMany(unnamed); }], ['命名', '讓 AI 幫忙命名', function () { autoName(unnamed); }], ['ok', '好']] : [['ok', '好']]
        );
        inst.setState({ stkTab: 'mine', stkQ: '' });
      }
    }

    // ---------- 讀圖上的字（OCR） ----------
    var OCR_MAP = 'warmth.stk.ocr';
    function ocrMap() { return lsGet(OCR_MAP, {}) || {}; }
    function ocrOf(id) { var m = ocrMap(), v = m[id]; return typeof v === 'string' ? v : ''; }
    function ocrReady() { return !!(window.WarmthOCR && window.WarmthOCR.ready('sticker')); }
    function ocrLib() { return window.WarmthOCR ? Promise.resolve(window.WarmthOCR) : (W.loadScript ? W.loadScript('ocr.js') : Promise.resolve(false)).then(function () { return window.WarmthOCR || null; }); }
    function clip(t, n) { return Array.from(String(t || '')).slice(0, n).join(''); }
    // 讀一張：讀到字就拿來當名字（原本是「表情N」的話），用途空著就寫「圖上寫著…」
    function ocrOne(st, O, auto) {
      return O.read(st.url, { sticker: true, noLocal: !!auto }).then(function (r) {
        var t = String(r && r.text || '').replace(/\s+/g, ' ').trim();
        var m = ocrMap(); m[st.id] = t; lsSet(OCR_MAP, m);
        if (!t) return { st: st, text: '' };
        var generic = /^表情\d+$/.test(st.name), base = clip(t, 16);
        var mn = st.meaning || clip('圖上寫著「' + clip(t, 30) + '」', 40);
        var tryName = function (k) {
          var nm = generic ? (k > 1 ? clip(base, 14) + k : base) : st.name;
          if (nm === st.name && mn === (st.meaning || '')) return Promise.resolve({ st: st, text: t });
          return W.api('/api/stickers/' + encodeURIComponent(st.id) + '/edit', { method: 'PUT', body: { name: nm, meaning: mn } }).then(function () {
            var ren = nm !== st.name;
            st.name = nm; st.meaning = mn; return { st: st, text: t, renamed: ren };
          }, function (e) {
            if (generic && k < 9 && /已經有一張/.test(e && e.message || '')) return tryName(k + 1);
            return { st: st, text: t };
          });
        };
        return tryName(1);
      });
    }
    function ocrMany(list, then, auto) {
      if (!list.length) { if (then) then({ read: 0, none: 0, err: '' }); return; }
      ocrLib().then(function (O) {
        if (!O) { flash('文字辨識沒有載入'); return; }
        var local = !(O.engineReady ? O.engineReady() : O.ready());
        var ov = progress(local ? '讀圖上的字（第一次要下載辨識資料）' : '讀圖上的字', '0 / ' + list.length), got = 0, none = 0, ren = 0, err = '', code = '';
        var step = function (i) {
          if (i >= list.length || err) return Promise.resolve();
          return ocrOne(list[i], O, auto).then(function (x) { if (x.text) got++; else none++; if (x.renamed) ren++; }, function (e) { err = e && e.message ? e.message : '讀不出來'; code = (e && e.code) || ''; })
            .then(function () { ov.set((i + 1) + ' / ' + list.length, (i + 1) / list.length); return step(i + 1); });
        };
        step(0).then(function () { return load(true); }).then(function () {
          // 自動讀字時後端剛好不能用（還沒部署、連不到、沒登入）：不跳錯誤，照平常的流程走
          if (auto && err && !got && !none && (/^(missing|down|auth|nokey|off)$/.test(code) || /還沒有設定文字辨識/.test(err))) { close(ov.el, function () { if (then) then({ soft: true, err: err }); }); return; }
          var res = { read: got, none: none, err: err };
          var noText = list.filter(function (st) { return /^表情\d+$/.test(st.name); });
          var msg = err ? esc(err) : '讀到 ' + got + ' 張圖上的字' + (ren ? '，其中 ' + ren + ' 張沒名字的直接拿來當名字' : '') + (none ? '；' + none + ' 張沒有字' : '') + '。角色會知道每張在說什麼，照圖上的話挑來用。';
          var btns = noText.length && !err ? [['命名', '沒字的讓 AI 看圖取名', function () { autoName(noText); }], ['ok', '好']] : [['ok', '好']];
          ov.finish(err ? '沒辦法讀字' : '讀好了', '<p class="xp-note">' + msg + (err ? '' : '<br>不滿意可以在「整理」裡改。') + '</p>', btns);
          if (then) then(res);
        });
      });
    }

    // ---------- AI 看圖取名 ----------
    function autoName(list) {
      if (!list.length) return;
      var ov = progress('AI 看圖取名', '0 / ' + list.length), ok = 0, err = '';
      var step = function (i) {
        if (i >= list.length || err) return Promise.resolve();
        return W.api('/api/stickers/' + encodeURIComponent(list[i].id) + '/describe', { method: 'POST', body: {} }).then(function () { ok++; }, function (e) {
          var m = e && e.message ? e.message : '失敗';
          if (/設定|看不到|模型/.test(m)) err = m;
        }).then(function () { ov.set((i + 1) + ' / ' + list.length, (i + 1) / list.length); return step(i + 1); });
      };
      step(0).then(function () { return load(true); }).then(function () {
        var blind = /看不到|設定/.test(err);
        ov.finish(err ? '沒辦法自動取名' : '取好名字了', '<p class="xp-note">' + (err ? esc(err) + '。' + (blind ? '可以改用「讀圖上的字」：用文字辨識讀出圖上的字當名字。' : '也可以在「整理」裡自己改。') : '幫 ' + ok + ' 張取了名字和用途；不滿意可以在「整理」裡改。') + '</p>',
          blind ? [['ocr', '讀圖上的字', function () { ocrMany(list.filter(function (st) { return !(st.id in ocrMap()); })); }], ['ok', '好']] : [['ok', '好']]);
      });
    }

    // ---------- 浮層 ----------
    function overlay(cls, html, label) {
      var el = document.createElement('div');
      el.className = 'xp-ov ' + cls;
      el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
      if (label) el.setAttribute('aria-label', label);
      el.innerHTML = html;
      root.appendChild(el);
      requestAnimationFrame(function () { requestAnimationFrame(function () { el.classList.add('xp-in'); }); });
      return el;
    }
    function close(el, then) {
      if (!el || el.__closing) return;
      el.__closing = true;
      el.classList.remove('xp-in'); el.classList.add('xp-out');
      setTimeout(function () { el.remove(); if (then) then(); }, REDUCE ? 10 : 300);
    }
    function progress(title, sub) {
      var el = overlay('xp-sheet sp-prog', '<div class="xp-scrim"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div><h3>' + esc(title) + '</h3>' +
        '<div class="sp-bar" aria-hidden="true"><i></i></div><p class="sp-sub" role="status" aria-live="polite">' + esc(sub) + '</p><div class="sp-more"></div></div>', title);
      return {
        el: el,
        set: function (t, k) { el.querySelector('.sp-sub').textContent = t; el.querySelector('.sp-bar i').style.width = Math.round(Math.min(1, k || 0) * 100) + '%'; },
        finish: function (t, html, btns) {
          el.querySelector('h3').textContent = t;
          el.querySelector('.sp-bar').remove(); el.querySelector('.sp-sub').remove();
          var more = el.querySelector('.sp-more');
          more.innerHTML = (html || '') + '<div class="xp-row">' + (btns || []).map(function (b, i) { return '<button type="button" class="' + (i === btns.length - 1 ? 'xp-go' : 'xp-b2') + '" data-b="' + i + '">' + esc(b[1]) + '</button>'; }).join('') + '</div>';
          more.addEventListener('click', function (e) { var b = e.target.closest('[data-b]'); if (!b) return; var B = btns[+b.getAttribute('data-b')]; close(el, B && B[2]); });
          el.querySelector('.xp-scrim').addEventListener('click', function () { close(el); });
          var f = more.querySelector('.xp-go'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* 略過 */ }
        }
      };
    }

    // ---------- 整理我的表情包 ----------
    var mgr = null, mgrQ = '';
    function openMgr() {
      if (mgr) return;
      inst.setState({ stkOn: false });
      mgr = overlay('xp-sheet sp-mgr', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="sp-hd"><h3>我的表情包</h3><button type="button" class="sp-x" data-x="close" aria-label="關閉">完成</button></div>' +
        '<p class="sp-cnt" data-cnt></p>' +
        '<div class="xp-row sp-acts"><button type="button" class="xp-go" data-x="up" aria-label="上傳表情包（可以一次選很多張）">＋ 上傳多張</button><button type="button" class="xp-b2" data-x="ocr">讀圖上的字</button><button type="button" class="xp-b2" data-x="ai">AI 命名</button></div>' +
        '<div class="sp-freq"><span class="sp-lb">角色多常主動丟表情包</span><div class="sp-chips" role="radiogroup" aria-label="角色多常主動丟表情包" data-freq>' +
          [['off', '不丟'], ['rare', '很少'], ['normal', '剛好'], ['often', '常常']].map(function (x) { return '<button type="button" role="radio" aria-checked="false" data-x="freq" data-v="' + x[0] + '">' + x[1] + '</button>'; }).join('') + '</div></div>' +
        '<label class="xp-field"><span class="sr">搜尋</span><input data-q placeholder="搜尋名字或用途" autocomplete="off"></label>' +
        '<div class="sp-grid" data-grid></div>' +
        '<p class="xp-note">存在這台裝置的聊天資料庫（瀏覽器），會跟聊天記錄一起寫進「設定 → 備份到檔案」，換手機時用備份還原。<span data-keep></span></p></div>', '我的表情包');
      mgr.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x],[data-id]');
        if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') { close(mgr); mgr = null; return; }
        if (x === 'up') { pick(); return; }
        if (x === 'ai') { var L = lib.mine.filter(function (s) { return /^表情\d+$/.test(s.name) || !s.meaning; }); if (!L.length) flash('每一張都有名字和用途了'); else autoName(L); return; }
        if (x === 'ocr') { var M = ocrMap(), L2 = lib.mine.filter(function (s) { return !(s.id in M); }); if (!L2.length) flash('每一張都讀過了（單張重讀：點那張）'); else ocrMany(L2); return; }
        if (x === 'freq') { setFreq(b.getAttribute('data-v')); return; }
        if (x === 'keep') { askKeep(); return; }
        var id = b.getAttribute('data-id'), st = lib.mine.find(function (s) { return s.id === id; });
        if (st) editSheet(st);
      });
      mgr.querySelector('[data-q]').addEventListener('input', function (e) { mgrQ = String(e.target.value || '').trim().toLowerCase(); paintMgr(); });
      load(true);
      paintMgr();
      keepNote();
      W.api('/api/sticker-freq').then(function (r) { paintFreq(r && r.freq); }, function () { paintFreq('normal'); });
    }
    var FREQ_TXT = { off: '角色不會自己丟表情包（你傳的 TA 還是看得懂）', rare: '心情很明顯時才丟一張', normal: '情緒到了就丟一張，大約三、四則一次', often: '開心、撒嬌、吐槽、晚安都會丟，大約兩、三則一次' };
    function paintFreq(f) {
      if (!mgr) return;
      Array.prototype.forEach.call(mgr.querySelectorAll('[data-x="freq"]'), function (b) { b.setAttribute('aria-checked', String(b.getAttribute('data-v') === f)); });
      var lb = mgr.querySelector('.sp-freq .sp-lb'); if (lb) lb.setAttribute('data-sub', FREQ_TXT[f] || '');
    }
    function setFreq(f) {
      paintFreq(f);
      W.api('/api/sticker-freq', { method: 'PUT', body: { freq: f } }).then(function () { flash('好了：' + (FREQ_TXT[f] || '')); }, function (e) { flash(e && e.message ? e.message : '沒有存到'); });
    }
    function paintMgr() {
      if (!mgr) return;
      var L = lib.mine.filter(function (s) { return !mgrQ || (s.name + ' ' + (s.meaning || '')).toLowerCase().indexOf(mgrQ) >= 0; });
      var nOff = lib.mine.filter(function (s) { return lib.off[s.id]; }).length;
      mgr.querySelector('[data-cnt]').textContent = lib.mine.length + ' 張' + (nOff ? '・' + nOff + ' 張角色不用' : '') + '・內建 ' + Object.keys(lib.builtin).length + ' 張也給角色用';
      mgr.querySelector('[data-grid]').innerHTML = L.length ? L.map(function (s) {
        var u = mediaURL(s.url);
        return '<button type="button" class="sp-cell' + (lib.off[s.id] ? ' sp-off' : '') + '" data-id="' + esc(s.id) + '" aria-label="' + esc(s.name + (s.meaning ? '，' + s.meaning : '') + (lib.off[s.id] ? '，角色不用' : '')) + '">' +
          '<i style="background-image:' + esc(u ? cssURL(u) : 'none') + '"></i><b>' + esc(s.name) + '</b></button>';
      }).join('') : '<p class="sp-empty">' + (lib.mine.length ? '找不到符合的表情包' : '還沒有表情包，按「＋ 上傳」一次選很多張') + '</p>';
    }
    function keepNote() {
      var el = mgr && mgr.querySelector('[data-keep]');
      if (!el || !navigator.storage || !navigator.storage.persisted) return;
      navigator.storage.persisted().then(function (on) {
        if (!mgr) return;
        el.innerHTML = on ? ' 這個瀏覽器已經設定「永久保存」，不會被自動清掉。' : ' <button type="button" class="sp-link" data-x="keep">請瀏覽器永久保存</button>（加到主畫面使用最穩）';
      }).catch(function () {});
    }
    function askKeep() {
      if (!navigator.storage || !navigator.storage.persist) { flash('這個瀏覽器不能設定，建議把網站加到主畫面使用'); return; }
      navigator.storage.persist().then(function (ok) { flash(ok ? '已經設定成永久保存' : '瀏覽器沒有答應：把網站加到主畫面使用最穩'); keepNote(); }).catch(function () { flash('沒辦法設定'); });
    }

    // ---------- 單張：名字、用途、角色用不用、刪除 ----------
    function editSheet(st) {
      if (!st) return;
      var u = mediaURL(st.url), on = !lib.off[st.id];
      var el = overlay('xp-sheet sp-ed', '<div class="xp-scrim" data-x="close"></div><div class="xp-panel" role="document"><div class="xp-grab" aria-hidden="true"></div>' +
        '<div class="sp-pv"><i style="background-image:' + esc(u ? cssURL(u) : 'none') + '"></i></div>' +
        '<label class="xp-field"><span class="sp-lb">名字</span><input data-n maxlength="16" value="' + esc(st.name) + '" autocomplete="off"></label>' +
        '<label class="xp-field"><span class="sp-lb">什麼時候用（角色看這個挑）</span><input data-m maxlength="40" value="' + esc(st.meaning || '') + '" placeholder="例如：開心到轉圈、想撒嬌的時候" autocomplete="off"></label>' +
        '<label class="sp-sw"><span><b>角色也會用這張</b><small>關掉的話只有你自己傳</small></span><input type="checkbox" role="switch" data-on' + (on ? ' checked' : '') + '></label>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="ocr">讀圖上的字</button><button type="button" class="xp-b2" data-x="ai">AI 看圖取名</button><button type="button" class="xp-b2 sp-del" data-x="del">刪除</button></div>' +
        '<div class="xp-row"><button type="button" class="xp-b2" data-x="send">傳這張</button><button type="button" class="xp-go" data-x="save">儲存</button></div></div>', '整理表情包：' + st.name);
      var nIn = el.querySelector('[data-n]'), mIn = el.querySelector('[data-m]'), sw = el.querySelector('[data-on]'), armed = 0;
      el.addEventListener('click', function (e) {
        var b = e.target.closest('[data-x]');
        if (!b) return;
        var x = b.getAttribute('data-x');
        if (x === 'close') { close(el); return; }
        if (x === 'send') { close(el); sendMine(st); return; }
        if (x === 'ai') {
          b.disabled = true; b.textContent = '看圖中…';
          W.api('/api/stickers/' + encodeURIComponent(st.id) + '/describe', { method: 'POST', body: {} }).then(function (r) {
            nIn.value = r.name || nIn.value; mIn.value = r.meaning || mIn.value; st.name = r.name; st.meaning = r.meaning; load(true);
          }, function (er) { flash(er && er.message ? er.message : '沒有成功'); }).then(function () { b.disabled = false; b.textContent = 'AI 看圖取名'; });
          return;
        }
        if (x === 'ocr') {
          b.disabled = true; b.textContent = '讀字中…';
          ocrLib().then(function (O) {
            if (!O) throw new Error('文字辨識沒有載入');
            var was = st.name;
            st.name = /^表情\d+$/.test(nIn.value) ? nIn.value : st.name;
            return ocrOne(st, O).then(function (r) {
              if (!r.text) { st.name = was; flash('這張圖上沒有讀到字'); return; }
              nIn.value = st.name; mIn.value = st.meaning || mIn.value;
              flash('圖上寫著：' + clip(r.text, 24)); load(true);
            });
          }).catch(function (er) { flash(er && er.message ? er.message : '讀不出來'); }).then(function () { b.disabled = false; b.textContent = '讀圖上的字'; });
          return;
        }
        if (x === 'del') {
          if (Date.now() - armed > 2500) { armed = Date.now(); b.textContent = '再按一次刪除'; return; }
          W.api('/api/stickers/' + encodeURIComponent(st.id), { method: 'DELETE' }).then(function () { close(el); flash('刪掉了'); return load(true); }, function (er) { flash(er && er.message ? er.message : '沒有刪掉'); });
          return;
        }
        if (x === 'save') {
          var nm = String(nIn.value || '').trim(), mn = String(mIn.value || '').trim(), want = sw.checked;
          if (!nm) { flash('幫它取個名字'); nIn.focus(); return; }
          var jobs = [];
          if (nm !== st.name || mn !== (st.meaning || '')) jobs.push(W.api('/api/stickers/' + encodeURIComponent(st.id) + '/edit', { method: 'PUT', body: { name: nm, meaning: mn } }));
          if (want === !!lib.off[st.id]) jobs.push(W.api('/api/stickers/' + encodeURIComponent(st.id) + '/off', { method: 'PUT', body: { off: !want } }));
          Promise.all(jobs).then(function () { close(el); flash('存好了'); return load(true); }, function (er) { flash(er && er.message ? er.message : '沒有存到'); });
        }
      });
      setTimeout(function () { try { nIn.focus({ preventScroll: true }); } catch (e) { /* 略過 */ } }, 80);
    }

    // ---------- 樣式 ----------
    if (!document.getElementById('sp-css')) {
      var css = document.createElement('style');
      css.id = 'sp-css';
      css.textContent =
        '.sp-bar{height:8px;border-radius:4px;background:rgba(255,255,255,.12);overflow:hidden;margin:6px 2px 10px}.sp-bar i{display:block;height:100%;width:0;border-radius:4px;background:linear-gradient(90deg,#FF9FCF,#9D8CFF);transition:width .25s}' +
        '.sp-sub{margin:0 2px;text-align:center;font-size:13px;color:#C9D6F5;font-variant-numeric:tabular-nums}.sp-fail{margin:8px 2px 0;font-size:12px;line-height:18px;color:#FFB3C1}' +
        '.sp-hd{display:flex;align-items:center;gap:8px}.sp-hd h3{flex:1;text-align:left!important;margin:0!important}.sp-x{height:36px;padding:0 14px;border:0;border-radius:18px;font-weight:800;font-size:13.5px;background:rgba(255,255,255,.1)}' +
        '.sp-cnt{margin:6px 2px 0;font-size:12.5px;color:#A9B6D6}.sp-acts{margin-top:10px}' +
        '.sp-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:8px;margin-top:12px;max-height:46vh;overflow-y:auto;overscroll-behavior:contain;padding:2px}' +
        '.sp-cell{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px 6px;border:0;border-radius:16px;background:rgba(255,255,255,.06);box-shadow:inset 0 0 0 1px rgba(255,255,255,.08);transition:transform .15s}' +
        '.sp-cell:active{transform:scale(.94)}.sp-cell i{display:block;width:58px;height:58px;background:center/contain no-repeat}.sp-cell b{max-width:100%;font-size:11px;font-weight:700;color:#D8E2FA;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}' +
        '.sp-cell.sp-off{opacity:.45}.sp-cell.sp-off b::after{content:" ・自用"}.sp-empty{grid-column:1/-1;margin:18px 0;text-align:center;font-size:13px;color:#A9B6D6}' +
        '.sp-link{border:0;padding:0;background:none;color:#9FCAFF;font-weight:800;text-decoration:underline;text-underline-offset:3px;font-size:12px}' +
        '.sp-pv{display:flex;justify-content:center;margin:2px 0 6px}.sp-pv i{display:block;width:132px;height:132px;background:center/contain no-repeat;border-radius:20px}' +
        '.sp-lb{display:block;margin:0 4px 6px;font-size:12px;font-weight:700;color:#A9B6D6}' +
        '.sp-sw{display:flex;align-items:center;gap:12px;margin-top:12px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.06)}.sp-sw span{flex:1}.sp-sw b{display:block;font-size:14px}.sp-sw small{display:block;font-size:12px;color:#A9B6D6}' +
        '.sp-sw input{appearance:none;-webkit-appearance:none;flex:none;position:relative;width:50px;height:30px;margin:0;border-radius:15px;background:rgba(255,255,255,.18);transition:background .25s;cursor:pointer}' +
        '.sp-sw input::after{content:"";position:absolute;top:2px;left:2px;width:26px;height:26px;border-radius:50%;background:#fff;box-shadow:0 2px 6px rgba(0,0,0,.35);transition:transform .3s cubic-bezier(.3,1.3,.5,1)}' +
        '.sp-sw input:checked{background:#34C759}.sp-sw input:checked::after{transform:translateX(20px)}.sp-del{color:#FFB3C1}' +
        '.sp-freq{margin-top:12px;padding:10px 12px;border-radius:16px;background:rgba(255,255,255,.05)}.sp-freq .sp-lb{margin:0 2px 8px}.sp-freq .sp-lb::after{content:attr(data-sub);display:block;margin-top:2px;font-weight:600;color:#7F8DB2}' +
        '.sp-chips{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px}.sp-chips button{height:34px;border:0;border-radius:17px;background:rgba(255,255,255,.08);color:#C9D6F5;font-weight:800;font-size:13px}' +
        '.sp-chips button[aria-checked="true"]{background:linear-gradient(110deg,rgba(143,184,255,.5),rgba(255,159,207,.45));color:#fff;box-shadow:inset 0 0 0 1px rgba(255,255,255,.25)}' +
        '.sp-acts{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.sp-acts button{min-width:0;padding:0 8px;white-space:nowrap}';
      document.head.appendChild(css);
    }
  });
})();
