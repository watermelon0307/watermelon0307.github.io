/* 餘溫 · 視覺小說模式的「介面與背景包」（window.YWVNSkin）
   一包＝一套對話框、選單字樣與一批背景圖（例如從自己買的遊戲解包出來的素材）。
   ・只能由使用者在這台裝置匯入（zip），存在 IndexedDB（warmth-vnskin），不會上傳、不會跟著雲端存檔走，可以刪
   ・zip 裡要有 manifest.json：
       { "type": "vnskin", "name": "…", "style": "ebox",
         "ui": { "textbox": "ui/textbox.webp", …, "menu": { "history": { "idle": "ui/…", "hover": "ui/…", "ar": 3.1 }, … } },
         "groups": [{ "id": "school", "name": "學校" }],
         "auto": { "dawn": "<場景 id>", "day": "…", "dusk": "…", "night": "…" },
         "scenes": [{ "id": "school/oldclass", "name": "階梯教室", "group": "school", "time": "day", "file": "bg/school/oldclass.webp" }],
         "names": { "林創": "#3F64A6", "左見": "#E2342D", "Load": "#7B4FE0" } }   ← 名牌顏色，可不寫
   ・只拿圖片和 manifest，其他檔案一律略過（不執行、不解析）
   style 決定舞台換哪一套版面（vn.css 的 [data-skin="…"]）；認不得的 style 就只換背景。 */
(function (root) {
  'use strict';
  if (root.YWVNSkin) return;
  var HERE = document.currentScript ? document.currentScript.src : location.href;
  // 內建的介面包放在 assets/vnskin/<id>/（同一種 manifest），代號 b:<id>；空盒子經過授權，預設就用它
  var BUILTIN = [{ id: 'emptybox', name: '空盒子' }], BASE = new URL('../assets/vnskin/', HERE).href;
  var STYLES = { ebox: 1 }, TIMES = { dawn: 1, day: 1, dusk: 1, night: 1 }, MENU = ['history', 'save', 'load', 'skip', 'auto', 'preferences', 'back'];
  var FILE_RE = /^[\w-]+(\/[\w.-]+)*\.(webp|png|jpe?g)$/i, ID_RE = /^[\w][\w ./-]{0,80}$/;
  var MAX_ZIP = 260 * 1024 * 1024, MAX_FILE = 16 * 1024 * 1024, MAX_N = 600;
  function str(x, n) { return typeof x === 'string' ? x.slice(0, n || 40) : ''; }

  // ---------- IndexedDB ----------
  var DB = 'warmth-vnskin', ST = 'skins', dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      var r = indexedDB.open(DB, 1);
      r.onupgradeneeded = function () { r.result.createObjectStore(ST, { keyPath: 'id' }); };
      r.onsuccess = function () { res(r.result); }; r.onerror = function () { dbP = null; rej(r.error); };
    });
    return dbP;
  }
  function tx(mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t = d.transaction(ST, mode), s = t.objectStore(ST), out = fn(s);
        t.oncomplete = function () { res(out && 'result' in out ? out.result : undefined); }; t.onerror = function () { rej(t.error); }; t.onabort = function () { rej(t.error || new Error('存不進去（空間不夠？）')); };
      });
    });
  }
  function list() {
    return tx('readonly', function (s) { return s.getAll(); }).then(function (all) {
      return (all || []).map(function (r) { return { id: 'u:' + r.id, name: r.name, style: r.manifest.style, scenes: r.manifest.scenes.length, size: r.size, at: r.at }; }).sort(function (a, b) { return b.at - a.at; });
    }).catch(function () { return []; }).then(function (l) { return BUILTIN.map(function (b) { return { id: 'b:' + b.id, name: b.name, builtin: true }; }).concat(l); });
  }

  // ---------- manifest：只留認得的欄位 ----------
  function clean(m) {
    if (!m || typeof m !== 'object' || m.type !== 'vnskin') return null;
    var ui = {}, menu = {}, u = m.ui && typeof m.ui === 'object' ? m.ui : {};
    Object.keys(u).slice(0, 40).forEach(function (k) { if (/^\w{1,24}$/.test(k) && FILE_RE.test(u[k])) ui[k] = u[k]; });
    var mu = u.menu && typeof u.menu === 'object' ? u.menu : {};
    MENU.forEach(function (k) {
      var e = mu[k]; if (!e || !FILE_RE.test(e.idle)) return;
      menu[k] = { idle: e.idle, hover: FILE_RE.test(e.hover) ? e.hover : e.idle, ar: Math.max(0.3, Math.min(12, +e.ar || 3)) };
    });
    var groups = (Array.isArray(m.groups) ? m.groups : []).filter(function (g) { return g && /^[\w-]{1,30}$/.test(g.id); }).slice(0, 40).map(function (g) { return { id: g.id, name: str(g.name, 20) || g.id }; });
    var scenes = (Array.isArray(m.scenes) ? m.scenes : []).filter(function (x) { return x && ID_RE.test(x.id) && FILE_RE.test(x.file); }).slice(0, MAX_N).map(function (x) {
      return { id: x.id, name: str(x.name, 24), group: /^[\w-]{1,30}$/.test(x.group) ? x.group : '', time: TIMES[x.time] ? x.time : 'day', file: x.file };
    });
    var auto = {}; Object.keys(TIMES).forEach(function (t) { if (m.auto && typeof m.auto[t] === 'string' && ID_RE.test(m.auto[t])) auto[t] = m.auto[t]; });
    // 名牌顏色：{ "林創": "#3F64A6", "左見": "#E2342D", "Load": "#7B4FE0" }（名字可部分包含；只收 #RRGGBB）
    var names = {}, nm = m.names && typeof m.names === 'object' ? m.names : {};
    Object.keys(nm).slice(0, 60).forEach(function (k) { var c = nm[k]; if (k.trim() && k.length <= 20 && typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c)) names[k.trim()] = c; });
    return { name: str(m.name, 24) || '我的介面', style: STYLES[m.style] ? m.style : '', ui: ui, menu: menu, groups: groups, scenes: scenes, auto: auto, names: names };
  }

  // ---------- 匯入 ----------
  function loadFflate() {
    if (root.fflate) return Promise.resolve(root.fflate);
    return new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = new URL('../vendor/fflate/fflate.umd.js', HERE).href;
      s.onload = function () { root.fflate ? res(root.fflate) : rej(new Error('解壓縮工具沒載到')); }; s.onerror = function () { rej(new Error('解壓縮工具沒載到')); };
      document.head.appendChild(s);
    });
  }
  function importZip(file) {
    if (!file) return Promise.reject(new Error('沒有選檔案'));
    if (file.size > MAX_ZIP) return Promise.reject(new Error('壓縮檔太大了（上限 260MB）'));
    return Promise.all([loadFflate(), file.arrayBuffer()]).then(function (r) {
      var ff = r[0];
      return new Promise(function (res, rej) {
        ff.unzip(new Uint8Array(r[1]), { filter: function (f) { return (/\.(png|webp|jpe?g)$/i.test(f.name) || /(^|\/)manifest\.json$/i.test(f.name)) && !/(^|\/)(__MACOSX|\.)/.test(f.name) && f.originalSize <= MAX_FILE; } }, function (err, out) { if (err) rej(new Error('壓縮檔打不開')); else res(out); });
      }).then(function (out) {
        var mk = Object.keys(out).filter(function (n) { return /(^|\/)manifest\.json$/i.test(n); }).sort(function (a, b) { return a.length - b.length; })[0];
        if (!mk) throw new Error('裡面沒有 manifest.json，不是介面包');
        var man = null; try { man = clean(JSON.parse(new TextDecoder().decode(out[mk]))); } catch (e) { man = null; }
        if (!man) throw new Error('manifest.json 看不懂（type 要是 vnskin）');
        var pre = mk.replace(/manifest\.json$/i, ''), blobs = {}, size = 0;
        Object.keys(out).forEach(function (n) {
          if (n.indexOf(pre) !== 0) return;
          var rel = n.slice(pre.length); if (!FILE_RE.test(rel)) return;
          var b = new Blob([out[n]], { type: /\.webp$/i.test(n) ? 'image/webp' : /\.png$/i.test(n) ? 'image/png' : 'image/jpeg' });
          blobs[rel] = b; size += b.size;
        });
        man.scenes = man.scenes.filter(function (x) { return !!blobs[x.file]; });
        Object.keys(man.ui).forEach(function (k) { if (!blobs[man.ui[k]]) delete man.ui[k]; });
        Object.keys(man.menu).forEach(function (k) { if (!blobs[man.menu[k].idle]) delete man.menu[k]; });
        if (!man.scenes.length && !Object.keys(man.ui).length) throw new Error('裡面沒有對得上的圖片');
        var id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
        return tx('readwrite', function (s) { s.put({ id: id, name: man.name, manifest: man, blobs: blobs, size: size, at: Date.now() }); }).then(function () { return 'u:' + id; });
      });
    });
  }

  // ---------- 讀一包 ----------
  var cache = {};
  function load(sid) {
    sid = String(sid || '');
    if (cache[sid]) return cache[sid];
    if (/^b:[\w-]+$/.test(sid) && BUILTIN.some(function (b) { return 'b:' + b.id === sid; })) {
      var dir = BASE + sid.slice(2) + '/';
      return (cache[sid] = fetch(dir + 'manifest.json').then(function (r) { if (!r.ok) throw new Error('manifest'); return r.json(); }).then(function (raw) {
        var m = clean(raw); if (!m) return null;
        var url = function (f) { return dir + f; };
        var ui = {}; Object.keys(m.ui).forEach(function (k) { ui[k] = url(m.ui[k]); });
        var menu = {}; Object.keys(m.menu).forEach(function (k) { var e = m.menu[k]; menu[k] = { idle: url(e.idle), hover: url(e.hover), ar: e.ar }; });
        var gn = {}, cnt = {}; m.groups.forEach(function (g) { gn[g.id] = g.name; });
        var scenes = m.scenes.map(function (x) { var k = x.group || '', no = cnt[k] = (cnt[k] || 0) + 1; return { id: x.id, name: x.name || (gn[k] ? gn[k] + ' ' + no : x.id.split('/').pop()), group: x.group, time: x.time, url: url(x.file) }; });
        return { id: sid, name: m.name, style: m.style, ui: ui, menu: menu, groups: m.groups, scenes: scenes, auto: m.auto, names: m.names || {}, builtin: true, made: {} };
      }).catch(function () { delete cache[sid]; return null; }));
    }
    if (!/^u:/.test(sid)) return Promise.resolve(null);
    var p = tx('readonly', function (s) { return s.get(sid.slice(2)); }).then(function (rec) {
      if (!rec || !rec.manifest) return null;
      var m = rec.manifest, made = {};
      var url = function (f) { var b = rec.blobs && rec.blobs[f]; if (!b) return ''; return made[f] || (made[f] = URL.createObjectURL(b)); };
      var ui = {}; Object.keys(m.ui).forEach(function (k) { var x = url(m.ui[k]); if (x) ui[k] = x; });
      var menu = {}; Object.keys(m.menu).forEach(function (k) { var e = m.menu[k]; menu[k] = { idle: url(e.idle), hover: url(e.hover) || url(e.idle), ar: e.ar }; });
      // 背景圖用到才做網址（上百張，一次全做沒必要）
      var gn = {}, cnt = {}; (m.groups || []).forEach(function (g) { gn[g.id] = g.name; });
      var scenes = m.scenes.map(function (x) { var k = x.group || '', no = cnt[k] = (cnt[k] || 0) + 1; var o = { id: x.id, name: x.name || (gn[k] ? gn[k] + ' ' + no : x.id.split('/').pop()), group: x.group, time: x.time }; Object.defineProperty(o, 'url', { get: function () { return url(x.file); }, enumerable: true }); return o; });
      return { id: sid, name: rec.name, style: m.style, ui: ui, menu: menu, groups: m.groups, scenes: scenes, auto: m.auto, names: m.names || {}, made: made };
    });
    cache[sid] = p = p.catch(function () { delete cache[sid]; return null; });
    return p;
  }
  function remove(sid) {
    var id = String(sid || '').replace(/^u:/, ''), c = cache[sid];
    if (c) { c.then(function (k) { if (k && k.made) Object.keys(k.made).forEach(function (f) { try { URL.revokeObjectURL(k.made[f]); } catch (e) { /* 略過 */ } }); }); delete cache[sid]; }
    return tx('readwrite', function (s) { s.delete(id); });
  }
  // 依時段挑一張：manifest 的 auto 有指定就用指定的；沒有就從同時段的背景裡挑（同一段聊天固定同一張）
  function sceneAt(skin, period, seed) {
    if (!skin || !skin.scenes.length) return null;
    var byId = function (id) { return skin.scenes.filter(function (x) { return x.id === id; })[0] || null; };
    var a = skin.auto && skin.auto[period] && byId(skin.auto[period]); if (a) return a;
    var pool = skin.scenes.filter(function (x) { return x.time === (period === 'dawn' ? 'day' : period); }); if (!pool.length) pool = skin.scenes;
    var h = 0; String(seed || '').split('').forEach(function (c) { h = (h * 31 + c.charCodeAt(0)) | 0; });
    return pool[Math.abs(h) % pool.length];
  }

  root.YWVNSkin = { list: list, load: load, importZip: importZip, remove: remove, sceneAt: sceneAt };
})(window);
