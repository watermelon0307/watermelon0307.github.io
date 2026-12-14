/* 相簿的資料層（window.WarmthAlbum）
 *
 * 存在這台裝置的 IndexedDB「warmth-album」；開了「雲端相簿」才另外備份到雲端（os/album-cloud.js）：
 *   photos：照片的資料（id、拍攝時間、加入時間、分類、相冊、角色、地點、標籤、備註、收藏、星等、留言、日記…）
 *   blobs ：圖檔。o:<id>＝原圖（永遠不改）、e:<id>＝編輯後的版本、t:<id>＝縮圖（最長邊 420px）
 *   kv    ：相冊（albums）、設定（prefs）、私密相冊的密碼雜湊（lock）
 * 多重身分：yw-idn.js 會自動把資料庫名稱換成各身分自己的，每個身分各自一本相簿。
 *
 * 其他頁可以直接存一張照片進來（例如相機、聊天）：
 *   WarmthAlbum.add(blob, { kind: ['chat'], chars: [{ id, name }], ai: true, src: 'chat', note: '…' })
 */
(function () {
  'use strict';
  if (window.WarmthAlbum) return;

  var DAY = 86400000, KEEP_DEL = 30 * DAY;
  var DBN = 'warmth-album', dbp = null;

  function open() {
    if (dbp) return dbp;
    dbp = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('這個瀏覽器不能存照片（沒有 IndexedDB）')); return; }
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      r.onsuccess = function () { res(r.result); };
      r.onerror = function () { dbp = null; rej(r.error || new Error('打不開相簿資料庫')); };
      r.onblocked = function () { /* 別的分頁還開著舊版：等它關 */ };
    });
    return dbp;
  }
  function tx(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, mode), out;
        try { out = fn(t); } catch (e) { rej(e); return; }
        t.oncomplete = function () { res(out && out.__req ? out.__req.result : out); };
        t.onerror = function () { rej(t.error || new Error('存不進去（可能是裝置空間不夠）')); };
        t.onabort = function () { rej(t.error || new Error('存不進去（可能是裝置空間不夠）')); };
      });
    });
  }
  function wrap(req) { return { __req: req }; }

  // ---------- 快取：photos 一次全讀進記憶體（幾千張的資料也才幾 MB） ----------
  var cache = null, listeners = [];
  function all() {
    if (cache) return Promise.resolve(cache);
    return tx('photos', 'readonly', function (t) { return wrap(t.objectStore('photos').getAll()); }).then(function (l) {
      cache = (l || []).map(norm);
      purge();
      return cache;
    });
  }
  function norm(p) {
    p.kind = Array.isArray(p.kind) ? p.kind : [];
    p.albums = Array.isArray(p.albums) ? p.albums : [];
    p.chars = Array.isArray(p.chars) ? p.chars : [];
    p.tags = Array.isArray(p.tags) ? p.tags : [];
    p.comments = Array.isArray(p.comments) ? p.comments : [];
    p.at = +p.at || +p.added || Date.now();
    p.added = +p.added || p.at;
    p.stars = Math.max(0, Math.min(5, +p.stars || 0));
    return p;
  }
  function emit(what) {
    if (what === 'photos') {
      try { localStorage.setItem('warmth.album.changed', Date.now()+'-'+Math.random()); } catch {}
    }
    listeners.slice().forEach(function (f) { try { f(what); } catch (e) { /* 略過 */ } }); }
  function on(f) { listeners.push(f); return function () { var i = listeners.indexOf(f); if (i >= 0) listeners.splice(i, 1); }; }
  function byId(id) { return (cache || []).find(function (p) { return p.id === id; }) || null; }

  /** keep＝從雲端拿回來的資料，不改修改時間（mt，雲端同步用來判斷哪一份比較新） */
  function put(list, keep) {
    list = [].concat(list);
    var now = Date.now();
    if (!keep) list.forEach(function (p) { p.mt = now; });
    return tx('photos', 'readwrite', function (t) { var s = t.objectStore('photos'); list.forEach(function (p) { s.put(p); }); }).then(function () {
      list.forEach(function (p) { var i = cache.findIndex(function (x) { return x.id === p.id; }); if (i >= 0) cache[i] = p; else cache.push(p); });
      emit('photos');
      return list;
    });
  }
  function patch(ids, fn) {
    return all().then(function () {
      var l = [].concat(ids).map(byId).filter(Boolean);
      l.forEach(function (p) { fn(p); });
      return put(l);
    });
  }

  // ---------- 圖檔 ----------
  var urls = {};
  function blob(key) { return tx('blobs', 'readonly', function (t) { return wrap(t.objectStore('blobs').get(key)); }); }
  /** 顯示用網址：t＝縮圖、f＝完整（編輯過的優先，否則原圖）、o＝原圖 */
  function url(id, which) {
    which = which || 't';
    var k = which + ':' + id;
    if (urls[k]) return Promise.resolve(urls[k]);
    var get = which === 't' ? blob('t:' + id).then(function (b) { return b || blob('e:' + id).then(function (e) { return e || blob('o:' + id); }); })
      : which === 'f' ? blob('e:' + id).then(function (b) { return b || blob('o:' + id); })
        : blob('o:' + id);
    return get.then(function (b) { if (!b) return ''; urls[k] = URL.createObjectURL(b); return urls[k]; });
  }
  function fullBlob(id) { return blob('e:' + id).then(function (b) { return b || blob('o:' + id); }); }
  function forget(id) { ['t', 'f', 'o'].forEach(function (w) { var k = w + ':' + id; if (urls[k]) { try { URL.revokeObjectURL(urls[k]); } catch (e) { /* 略過 */ } delete urls[k]; } }); }

  function loadImg(b) {
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(b), im = new Image();
      im.onload = function () { res({ im: im, u: u }); };
      im.onerror = function () { URL.revokeObjectURL(u); rej(new Error('這張圖片讀不出來')); };
      im.src = u;
    });
  }
  function canvasBlob(cv, type, q) {
    return new Promise(function (res) {
      if (cv.toBlob) cv.toBlob(function (b) { res(b); }, type || 'image/jpeg', q || 0.86);
      else { var d = cv.toDataURL(type || 'image/jpeg', q || 0.86), bin = atob(d.split(',')[1]), a = new Uint8Array(bin.length); for (var i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); res(new Blob([a], { type: type || 'image/jpeg' })); }
    });
  }
  /** 縮圖＋差異雜湊（dHash，判斷相似照片用） */
  function derive(b) {
    return loadImg(b).then(function (o) {
      var im = o.im, w = im.naturalWidth || 1, h = im.naturalHeight || 1, k = Math.min(1, 420 / Math.max(w, h));
      var cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      var g = cv.getContext('2d'); g.drawImage(im, 0, 0, cv.width, cv.height);
      var hc = document.createElement('canvas'); hc.width = 9; hc.height = 8;
      var hg = hc.getContext('2d'); hg.drawImage(im, 0, 0, 9, 8);
      var d = hg.getImageData(0, 0, 9, 8).data, bits = '', hex = '', avg = [0, 0, 0];
      for (var y = 0; y < 8; y++) for (var x = 0; x < 8; x++) {
        var i = (y * 9 + x) * 4, j = i + 4, a = d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11, c = d[j] * 0.3 + d[j + 1] * 0.59 + d[j + 2] * 0.11;
        bits += a > c ? '1' : '0';
        avg[0] += d[i]; avg[1] += d[i + 1]; avg[2] += d[i + 2];
      }
      for (var q = 0; q < 64; q += 4) hex += parseInt(bits.slice(q, q + 4), 2).toString(16);
      var col = 'rgb(' + avg.map(function (v) { return Math.round(v / 64); }).join(',') + ')';
      URL.revokeObjectURL(o.u);
      return canvasBlob(cv, 'image/jpeg', 0.8).then(function (tb) { return { thumb: tb, w: w, h: h, hash: hex, col: col }; });
    });
  }
  function ham(a, b) {
    if (!a || !b || a.length !== b.length) return 64;
    var n = 0;
    for (var i = 0; i < a.length; i++) { var x = parseInt(a[i], 16) ^ parseInt(b[i], 16); while (x) { n += x & 1; x >>= 1; } }
    return n;
  }
  function uid() { return 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  var VIDEO = /^video\//, OK = /^(image|video)\//;
  /** 存一張進來。b＝Blob／File；meta 可帶 at、kind、albums、chars、place、tags、note、ai、src、name */
  function add(b, meta) {
    meta = meta || {};
    if (!b || !OK.test(b.type || 'image/')) return Promise.reject(new Error('只能放圖片或影片'));
    var isVid = VIDEO.test(b.type || '');
    // 瀏覽器解不開的格式（例如非 Safari 的 HEIC）：照樣存原檔，只是沒有縮圖
    var mk = isVid ? Promise.resolve({ thumb: null, w: 0, h: 0, hash: '', col: '#223' }) : derive(b).catch(function () { return { thumb: null, w: 0, h: 0, hash: '', col: '#2A2440', raw: true }; });
    return all().then(function () { return mk; }).then(function (d) {
      var now = Date.now();
      var p = norm({
        id: meta.id || uid(), at: +meta.at || (b.lastModified && b.lastModified < now ? b.lastModified : now), added: now,
        name: String(meta.name || b.name || '').slice(0, 120), type: b.type || 'image/jpeg', size: b.size || 0, w: d.w, h: d.h, hash: d.hash, col: d.col, video: isVid, raw: !!d.raw,
        kind: meta.kind || [], albums: meta.albums || [], chars: meta.chars || [], place: meta.place || '', tags: meta.tags || [], note: meta.note || '',
        fav: !!meta.fav, stars: meta.stars || 0, ai: !!meta.ai, src: meta.src || 'import', origin: meta.origin || '', priv: !!meta.priv
      });
      return tx('blobs', 'readwrite', function (t) {
        var s = t.objectStore('blobs');
        s.put(b, 'o:' + p.id);
        if (d.thumb) s.put(d.thumb, 't:' + p.id);
      }).then(function () { return put(p); }).then(function () { return p; });
    });
  }
  /** 編輯後存回：保留原圖，e: 換成新的；copy＝另存一張新的 */
  // 保留原圖與所有 ID 引用，避免選檔期間另一個分頁已更新照片。
  async function replaceImage(id, file, mt) {
    if (!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)) throw Error('請選擇 PNG、JPEG、WebP 或 AVIF');
    const d = await derive(file);
    if (!d.thumb) throw Error('無法建立縮圖');
    let next;
    await tx(['photos','blobs'], 'readwrite', t => {
      const photos = t.objectStore('photos'), blobs = t.objectStore('blobs');
      const req = photos.get(id);
      req.onsuccess = () => {
        const p = req.result;
        if (!p || p.mt !== mt || p.del || p.priv || p.video || p.raw) return;
        next = {...p, edited:(p.edited || 0)+1, mt:Math.max(Date.now(), (mt || 0)+1)};
        blobs.put(file, 'e:'+id);
        blobs.put(d.thumb, 't:'+id);
        photos.put(next);
      };
    });
    if (!next) throw Error('照片狀態已變更，請重新整理');
    forget(id);
    const current = byId(id);
    if (current) Object.assign(current, next);
    emit('photos');
  }
  function saveEdit(id, b, copy) {
    var p = byId(id);
    if (!p) return Promise.reject(new Error('找不到這張照片'));
    if (copy) {
      var m = JSON.parse(JSON.stringify(p)); delete m.id; m.src = 'edit'; m.name = (p.name || '照片') + '（副本）'; m.fav = false;
      return add(b, m);
    }
    return derive(b).then(function (d) {
      return tx('blobs', 'readwrite', function (t) { var s = t.objectStore('blobs'); s.put(b, 'e:' + id); s.put(d.thumb, 't:' + id); });
    }).then(function () { forget(id); p.edited = (p.edited || 0) + 1; p.hash = p.hash; return put(p); });
  }
  function revert(id) {
    var p = byId(id);
    if (!p) return Promise.resolve();
    return blob('o:' + id).then(function (o) { return o && !p.video ? derive(o) : null; }).then(function (d) {
      return tx('blobs', 'readwrite', function (t) { var s = t.objectStore('blobs'); s.delete('e:' + id); if (d) s.put(d.thumb, 't:' + id); });
    }).then(function () { forget(id); p.edited = 0; return put(p); });
  }

  // ---------- 刪除：先進「最近刪除」，30 天後才真的刪 ----------
  function trash(ids) { var now = Date.now(); return patch(ids, function (p) { p.del = now; }); }
  function restore(ids) { return patch(ids, function (p) { delete p.del; }); }
  function destroy(ids, fromCloud) {
    ids = [].concat(ids);
    if (!fromCloud && ids.length) kget('gone', {}).then(function (g) { g = g && typeof g === 'object' ? g : {}; var now = Date.now(); ids.forEach(function (id) { g[id] = now; }); kset('gone', g); });
    return tx(['photos', 'blobs'], 'readwrite', function (t) {
      var s = t.objectStore('photos'), b = t.objectStore('blobs');
      ids.forEach(function (id) { s.delete(id); b.delete('o:' + id); b.delete('e:' + id); b.delete('t:' + id); });
    }).then(function () {
      cache = (cache || []).filter(function (p) { return ids.indexOf(p.id) < 0; });
      ids.forEach(forget);
      emit('photos');
    });
  }
  function purge() {
    var old = (cache || []).filter(function (p) { return p.del && Date.now() - p.del > KEEP_DEL; }).map(function (p) { return p.id; });
    if (old.length) destroy(old);
  }

  // ---------- kv：相冊、設定、密碼 ----------
  var kvc = {};
  function kget(k, d) {
    if (k in kvc) return Promise.resolve(kvc[k] === undefined ? d : kvc[k]);
    return tx('kv', 'readonly', function (t) { return wrap(t.objectStore('kv').get(k)); }).then(function (v) { kvc[k] = v; return v === undefined ? d : v; }, function () { return d; });
  }
  function kset(k, v) { kvc[k] = v; return tx('kv', 'readwrite', function (t) { t.objectStore('kv').put(v, k); }).then(function () { emit(k); return v; }); }

  /** 相冊：{ id, n, parent, cover, style, at, kind:'user'|'char', char } */
  function albums() { return kget('albums', []).then(function (l) { return Array.isArray(l) ? l : []; }); }
  function saveAlbums(l, keep) {
    return albums().then(function (old) {
      var ids = l.map(function (a) { return a.id; }), gone = old.filter(function (a) { return ids.indexOf(a.id) < 0; });
      if (!keep) kset('albumsAt', Date.now());
      if (!keep && gone.length) kget('goneA', {}).then(function (g) { g = g && typeof g === 'object' ? g : {}; gone.forEach(function (a) { g[a.id] = Date.now(); }); kset('goneA', g); });
      return kset('albums', l);
    });
  }
  function mkAlbum(n, extra) {
    return albums().then(function (l) {
      var a = Object.assign({ id: 'a' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), n: String(n || '新相冊').slice(0, 30), parent: '', cover: '', style: 'gallery', at: Date.now() }, extra || {});
      l.push(a);
      return saveAlbums(l).then(function () { return a; });
    });
  }
  function prefs() { return kget('prefs', {}).then(function (o) { return o && typeof o === 'object' ? o : {}; }); }
  function setPrefs(p) { return prefs().then(function (o) { return kset('prefs', Object.assign({}, o, p)); }); }

  // 私密相冊：PBKDF2 雜湊存 kv 的 lock；解鎖狀態只在這一頁的記憶體
  function hashPin(pin, salt) {
    if (!(window.crypto && crypto.subtle)) return Promise.resolve('plain:' + salt + ':' + pin);
    var enc = new TextEncoder();
    return crypto.subtle.importKey('raw', enc.encode(String(pin)), 'PBKDF2', false, ['deriveBits']).then(function (key) {
      return crypto.subtle.deriveBits({ name: 'PBKDF2', salt: enc.encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
    }).then(function (bits) { return Array.from(new Uint8Array(bits)).map(function (x) { return x.toString(16).padStart(2, '0'); }).join(''); });
  }
  var unlocked = false;
  function hasLock() { return kget('lock', null).then(function (l) { return !!(l && l.h); }); }
  function setLock(pin) { var salt = Math.random().toString(36).slice(2); return hashPin(pin, salt).then(function (h) { unlocked = true; return kset('lock', { h: h, s: salt, at: Date.now() }); }); }
  function unlock(pin) { return kget('lock', null).then(function (l) { if (!l) return true; return hashPin(pin, l.s).then(function (h) { unlocked = h === l.h; return unlocked; }); }); }
  function lock() { unlocked = false; emit('lock'); }

  /** 從雲端拿回來的一張：照原本的 id 與資料存進來（o＝原圖、e＝編輯後，可以沒有） */
  function addRemote(meta, o, e) {
    var src = e || o, isVid = /^video\//.test(meta.type || (o && o.type) || '');
    var mk = isVid ? Promise.resolve(null) : derive(src).catch(function () { return null; });
    return all().then(function () { return mk; }).then(function (d) {
      var p = norm(JSON.parse(JSON.stringify(meta)));
      if (d) { p.w = p.w || d.w; p.h = p.h || d.h; p.hash = p.hash || d.hash; p.col = p.col || d.col; p.raw = false; }
      return tx('blobs', 'readwrite', function (t) {
        var s = t.objectStore('blobs');
        if (o) s.put(o, 'o:' + p.id);
        if (e) s.put(e, 'e:' + p.id); else s.delete('e:' + p.id);
        if (d && d.thumb) s.put(d.thumb, 't:' + p.id);
      }).then(function () { forget(p.id); return put(p, true); }).then(function () { return p; });
    });
  }
  function kv(k, v) { return v === undefined ? kget(k, null) : kset(k, v); }

  // 生物辨識（Face ID／Touch ID／指紋）：用 WebAuthn 的「這台裝置的平台驗證器」。只在這台裝置把關，和密碼一樣：
  // 通過裝置的使用者驗證（UV）才解鎖；憑證 id 存在 kv 的 lock.bio。換裝置、清掉資料就要重新設定。
  function b64u(buf) { return btoa(String.fromCharCode.apply(null, new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); }
  function unb64u(s) { s = String(s).replace(/-/g, '+').replace(/_/g, '/'); while (s.length % 4) s += '='; var b = atob(s), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return a; }
  function rnd(n) { var a = new Uint8Array(n); crypto.getRandomValues(a); return a; }
  function bioAvailable() {
    try {
      var P = window.PublicKeyCredential;
      if (!P || !navigator.credentials || !window.isSecureContext || typeof P.isUserVerifyingPlatformAuthenticatorAvailable !== 'function') return Promise.resolve(false);
      return P.isUserVerifyingPlatformAuthenticatorAvailable().catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function bioOn() { return kget('lock', null).then(function (l) { return !!(l && l.bio && l.bio.id); }); }
  function bioEnroll() {
    return kget('lock', null).then(function (l) {
      if (!l || !l.h) throw new Error('先設定密碼，再開啟生物辨識');
      return navigator.credentials.create({ publicKey: {
        rp: { name: '餘溫相簿' }, user: { id: rnd(16), name: 'warmth-album', displayName: '私密相冊' }, challenge: rnd(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none'
      } }).then(function (c) {
        if (!c) throw new Error('沒有完成');
        l.bio = { id: b64u(c.rawId), at: Date.now() };
        return kset('lock', l);
      });
    });
  }
  function bioOff() { return kget('lock', null).then(function (l) { if (l) { delete l.bio; return kset('lock', l); } }); }
  function bioUnlock() {
    return kget('lock', null).then(function (l) {
      if (!l || !l.bio) throw new Error('還沒開啟生物辨識');
      return navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64u(l.bio.id) }], userVerification: 'required', timeout: 60000 } });
    }).then(function (a) {
      var ad = a && a.response && a.response.authenticatorData ? new Uint8Array(a.response.authenticatorData) : null;
      unlocked = !!(ad && ad.length > 32 && (ad[32] & 0x05) === 0x05);     // UP＋UV 兩個旗標都要有
      return unlocked;
    });
  }

  function usage() {
    return tx('blobs', 'readonly', function (t) { return wrap(t.objectStore('blobs').getAll()); }).then(function (l) {
      var n = 0; (l || []).forEach(function (b) { n += (b && b.size) || 0; }); return n;
    });
  }

  // 用同一筆交易讀取最新權限及縮圖，不採用相簿頁快取。
  async function archiveThumb(id) {
    let thumb = null;
    await tx(['photos','blobs'],'readonly', t=>{
      const req = t.objectStore('photos').get(id);
      req.onsuccess = ()=>{
        const p = req.result;
        if (!p || p.priv || p.del || p.video) return;
        const image = t.objectStore('blobs').get('t:'+id);
        image.onsuccess = ()=>{ thumb = image.result || null; };
      };
    });
    return thumb;
  }

  window.WarmthAlbum = {
    archiveThumb: archiveThumb, all: all, byId: byId, add: add, put: put, patch: patch, url: url, blob: blob, fullBlob: fullBlob, saveEdit: saveEdit, replaceImage: replaceImage, revert: revert,
    trash: trash, restore: restore, destroy: destroy, albums: albums, saveAlbums: saveAlbums, mkAlbum: mkAlbum, prefs: prefs, setPrefs: setPrefs,
    hasLock: hasLock, setLock: setLock, unlock: unlock, lock: lock, isUnlocked: function () { return unlocked; },
    addRemote: addRemote, kv: kv, bioAvailable: bioAvailable, bioOn: bioOn, bioEnroll: bioEnroll, bioOff: bioOff, bioUnlock: bioUnlock,
    on: on, ham: ham, loadImg: loadImg, canvasBlob: canvasBlob, usage: usage, KEEP_DEL: KEEP_DEL, DAY: DAY
  };
})();
