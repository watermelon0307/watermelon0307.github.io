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
    var pending = new Promise(function (res, rej) {
      if (!window.indexedDB) { rej(new Error('這個瀏覽器不能存照片（沒有 IndexedDB）')); return; }
      var r = indexedDB.open(DBN, 1);
      r.onupgradeneeded = function () {
        var db = r.result;
        if (!db.objectStoreNames.contains('photos')) db.createObjectStore('photos', { keyPath: 'id' });
        if (!db.objectStoreNames.contains('blobs')) db.createObjectStore('blobs');
        if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
      };
      r.onsuccess = function () {
        var db = r.result;
        if (dbp !== pending) { db.close(); return; }
        db.onversionchange = function () { db.close(); if (dbp === pending) dbp = null; };
        db.onclose = function () { if (dbp === pending) dbp = null; };
        res(db);
      };
      r.onerror = function () { rej(r.error || new Error('打不開相簿資料庫')); };
      r.onblocked = function () { rej(new DOMException('相簿正由其他分頁開啟', 'BlockedError')); };
    });
    dbp = pending;
    pending.catch(function () { if (dbp === pending) dbp = null; });
    return pending;
  }
  function tx(store, mode, fn) {
    return open().then(function (db) {
      return new Promise(function (res, rej) {
        var t = db.transaction(store, mode), out, reason;
        t.oncomplete = function () { res(out && out.__req ? out.__req.result : out); };
        t.onerror = function (e) { reason = reason || e.target.error; };
        t.onabort = function () { rej(reason || t.error || new Error('存不進去（可能是裝置空間不夠）')); };
        try { out = fn(t); } catch (e) { reason=e; try { t.abort(); } catch { rej(e); } }
      });
    });
  }
  function wrap(req) { return { __req: req }; }

  // ---------- 快取：photos 一次全讀進記憶體（幾千張的資料也才幾 MB） ----------
  var cache = null, listeners = [], positions = new Map(), reading = null, stale = false;
  // 一個位置索引即可同時供縮圖、選取及批次修改使用。只在載入和永久刪除後重建。
  function indexRows(rows) {
    cache = rows;
    positions.clear();
    rows.forEach(function (p, i) { positions.set(p.id, i); });
  }
  function all() {
    if (cache && !stale) return Promise.resolve(cache);
    if (reading) return reading;
    var next = tx('photos', 'readonly', function (t) { return wrap(t.objectStore('photos').getAll()); }).then(function (list) {
      if (reading !== next) return all();
      var rows = (list || []).map(norm);
      if (cache) {
        var previous = cache;
        indexRows(rows);
        previous.forEach(function (p) {
          var latest = byId(p.id);
          if (!latest || latest.mt !== p.mt || latest.priv !== p.priv || latest.del !== p.del || latest.edited !== p.edited) forget(p.id);
        });
      } else indexRows(rows);
      stale = false;
      purge();
      return cache;
    }).finally(function () { if (reading === next) reading = null; });
    reading = next;
    return reading;
  }
  window.addEventListener('storage', function (event) {
    if (window.YWIdn?.isCurrent?.() === false) return;
    if (event.key === 'warmth.album.lockChanged') {
      var wasOpen = unlocked;
      delete kvc.lock;
      cancelUnlock();
      unlocked = false;
      emit(wasOpen ? 'external-lock' : 'external-pin');
      return;
    }
    if (event.key !== 'warmth.album.changed' || (!cache && !reading)) return;
    // 另一個同身分畫面剛寫完。只有下次讀取或相簿刷新才抓新資料，不重送通知。
    stale = true;
    reading = null;
    emit('external');
  });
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
  function position(id) {
    var i = positions.get(id);
    if (i === undefined || cache[i]?.id === id) return i;
    // 相容舊呼叫端直接排序 all() 回傳的陣列。
    indexRows(cache);
    return positions.get(id);
  }
  function byId(id) { return cache?.[position(id)] || null; }

  /** keep＝從雲端拿回來的資料，不改修改時間（mt，雲端同步用來判斷哪一份比較新） */
  function put(list, keep) {
    if (!cache || stale) return all().then(function () { return put(list, keep); });
    list = [].concat(list);
    var now = Date.now();
    if (!keep) list.forEach(function (p) { p.mt = now; });
    return tx('photos', 'readwrite', function (t) { var s = t.objectStore('photos'); list.forEach(function (p) { s.put(p); }); }).then(function () {
      list.forEach(function (p) {
        var i = position(p.id);
        if (i !== undefined) cache[i] = p;
        else { positions.set(p.id, cache.length); cache.push(p); }
      });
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

  // 僅合併瀏覽時間。另一個畫面可能剛好上鎖、移除或更新了這一張，
  // 不得把檢視器尚未刷新的整份舊資料寫回去。
  async function markViewed(id) {
    var now = Date.now(), saved = false;
    await tx('photos', 'readwrite', function (t) {
      var store = t.objectStore('photos'), request = store.get(id);
      request.onsuccess = function () {
        var p = request.result;
        if (!p || p.del || (p.priv && !unlocked)) return;
        p.viewed = now;
        store.put(p);
        saved = true;
      };
    });
    if (!saved) return false;
    var row = byId(id);
    if (row) row.viewed = now;
    emit('viewed');
    return true;
  }
  // ---------- 圖檔 ----------
  var urls = {};
  // Some WebKit sessions can commit structured data but reject even a small
  // Blob in IndexedDB. Fall back only after the *whole* transaction aborts.
  // Read both representations indefinitely, with no bulk conversion on open.
  let preferBuffer=false;
  function material(value){
    if(!value||value.format!=='warmth.album/bytes-1')return value;
    if(!(value.bytes instanceof ArrayBuffer)||value.bytes.byteLength!==value.size||
      typeof value.type!=='string')throw Error('照片資料不完整');
    return new Blob([value.bytes],{type:value.type});
  }
  function blob(key){
    return tx('blobs','readonly',t=>wrap(t.objectStore('blobs').get(key))).then(material);
  }
  async function encodeMedia(parts){
    const packed={};
    for(const [key,value] of Object.entries(parts)){
      if(!value){packed[key]=null;continue;}
      const bytes=await value.arrayBuffer();
      if(bytes.byteLength!==value.size)throw Error('讀取圖片失敗');
      packed[key]={format:'warmth.album/bytes-1',size:value.size,type:value.type,bytes};
    }
    return packed;
  }
  async function commitMedia(id,parts,change){
    async function write(values){
      let next=null,failed;
      await tx(['photos','blobs'],'readwrite',t=>{
        const photos=t.objectStore('photos'),blobs=t.objectStore('blobs');
        const req=photos.get(id);
        req.onsuccess=()=>{
          if(window.YWIdn?.isCurrent?.()===false)return;
          next=change(req.result);
          if(!next)return;
          try{
            for(const [k,v] of Object.entries(values)){
              if(v)blobs.put(v,k+':'+id);
              else blobs.delete(k+':'+id);
            }
            photos.put(next);
          }catch(e){failed=e;t.abort();}
        };
      }).catch(e=>{throw failed||e;});
      if(!next)throw Error('照片狀態已變更，請重新整理');
      return next;
    }
    let next;
    if(preferBuffer)next=await write(await encodeMedia(parts));
    else{
      try{next=await write(parts);}
      catch(e){
        if(e.name!=='DataCloneError'&&!(e.name==='UnknownError'&&/blob|file data/i.test(e.message)))throw e;
        next=await write(await encodeMedia(parts));
        preferBuffer=true;
      }
    }
    forget(id);
    if(cache){
      const pos=position(id);
      if(pos===undefined){positions.set(id,cache.length);cache.push(next);}
      else Object.assign(cache[pos],next);
    }
    emit('photos');
    return next;
  }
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
      p.mt=now;
      return commitMedia(p.id,{o:b,t:d.thumb},old=>old?null:p);
    });
  }
  /** 編輯後存回：保留原圖，e: 換成新的；copy＝另存一張新的 */
  // 保留原圖與所有 ID 引用，避免選檔期間另一個分頁已更新照片。
  async function replaceImage(id, file, mt) {
    if (!/^image\/(png|jpeg|webp|avif)$/i.test(file.type)) throw Error('請選擇 PNG、JPEG、WebP 或 AVIF');
    const d = await derive(file);
    if (!d.thumb) throw Error('無法建立縮圖');
    await commitMedia(id,{e:file,t:d.thumb},p=>{
      if(!p||p.mt!==mt||p.del||p.priv||p.video||p.raw)return null;
      return {...p,edited:(p.edited||0)+1,mt:Math.max(Date.now(),(mt||0)+1)};
    });
  }
  async function saveEdit(id,b,copy){
    const p=byId(id);
    if(!p||p.del||p.priv&&!unlocked)throw Error('找不到這張照片');
    if(copy){
      const m=JSON.parse(JSON.stringify(p));
      delete m.id;m.src='edit';m.name=(p.name||'照片')+'（副本）';m.fav=false;
      return add(b,m);
    }
    const mt=p.mt,d=await derive(b);
    if(!d.thumb)throw Error('無法建立縮圖');
    return [await commitMedia(id,{e:b,t:d.thumb},old=>{
      if(!old||old.del||old.priv&&!unlocked||old.mt!==mt)return null;
      return {...old,edited:(old.edited||0)+1,mt:Math.max(Date.now(),(mt||0)+1)};
    })];
  }
  async function revert(id){
    const p=byId(id);
    if(!p)return;
    const mt=p.mt,o=await blob('o:'+id);
    if(!o)throw Error('找不到原圖');
    const d=p.video?null:await derive(o);
    return [await commitMedia(id,{e:null,t:d&&d.thumb},old=>{
      if(!old||old.del||old.priv&&!unlocked||old.mt!==mt)return null;
      return {...old,edited:0,mt:Math.max(Date.now(),(mt||0)+1)};
    })];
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
      if (cache) {
        var gone = new Set(ids);
        indexRows(cache.filter(function (p) { return !gone.has(p.id); }));
      }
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
  // 已隱藏、取消或開始下一次驗證，就不能再採用上次非同步驗證的結果。
  var unlocked = false, verification = 0;
  // 確認是否有密碼時不能把讀取錯誤當成尚未設定。
  function readLock() {
    return tx('kv', 'readonly', function (t) { return wrap(t.objectStore('kv').get('lock')); });
  }
  function hasLock() { return readLock().then(function (l) { return !!(l && l.h); }); }
  async function setLock(pin) {
    var attempt = ++verification, salt = Math.random().toString(36).slice(2);
    if (await hasLock() && !unlocked) throw Error('請先輸入原密碼');
    var h = await hashPin(pin, salt);
    if (attempt !== verification) return false;
    var record = { h: h, s: salt, at: Date.now() };
    // 交易完成前不更新快取或解鎖，避免寫入失敗後畫面誤報成功。
    await tx('kv', 'readwrite', function (t) { t.objectStore('kv').put(record, 'lock'); });
    kvc.lock = record;
    try { localStorage.setItem('warmth.album.lockChanged', Date.now()+'-'+Math.random()); } catch {}
    if (attempt !== verification) return false;
    unlocked = true;
    emit('lock');
    return record;
  }
  async function unlock(pin) {
    var attempt = ++verification, l = await readLock();
    if (!l || !l.h || attempt !== verification) return false;
    var h = await hashPin(pin, l.s);
    if (attempt !== verification) return false;
    unlocked = h === l.h;
    return unlocked;
  }
  function cancelUnlock() { verification++; }
  function lock() { cancelUnlock(); unlocked = false; emit('lock'); }

  /** 從雲端拿回來的一張：照原本的 id 與資料存進來（o＝原圖、e＝編輯後，可以沒有） */
  function addRemote(meta, o, e) {
    var src = e || o, isVid = /^video\//.test(meta.type || (o && o.type) || '');
    var mk = isVid ? Promise.resolve(null) : derive(src).catch(function () { return null; });
    return all().then(function () { return mk; }).then(function (d) {
      var p = norm(JSON.parse(JSON.stringify(meta)));
      if (d) { p.w = p.w || d.w; p.h = p.h || d.h; p.hash = p.hash || d.hash; p.col = p.col || d.col; p.raw = false; }
      const parts={e:e||null,t:d&&d.thumb};
      if(o)parts.o=o;
      if(e&&!p.edited)p.edited=1;
      if(!e)p.edited=0;
      return commitMedia(p.id,parts,old=>old&&(old.mt||0)>(p.mt||0)?null:p);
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
    var attempt = ++verification;
    return kget('lock', null).then(function (l) {
      if (attempt !== verification) return null;
      if (!l || !l.bio) throw new Error('還沒開啟生物辨識');
      return navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64u(l.bio.id) }], userVerification: 'required', timeout: 60000 } });
    }).then(function (a) {
      if (attempt !== verification) return false;
      var ad = a && a.response && a.response.authenticatorData ? new Uint8Array(a.response.authenticatorData) : null;
      unlocked = !!(ad && ad.length > 32 && (ad[32] & 0x05) === 0x05);     // UP＋UV 兩個旗標都要有
      return unlocked;
    });
  }

  function usage() {
    // ArrayBuffer fallbacks contain the actual bytes. Count one row at a time.
    let size=0;
    return tx('blobs','readonly',t=>{
      const req=t.objectStore('blobs').openCursor();
      req.onsuccess=()=>{
        const cur=req.result;
        if(cur){size+=cur.value?.size||0;cur.continue();}
      };
    }).then(()=>size);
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
        image.onsuccess = ()=>{ thumb = material(image.result) || null; };
      };
    });
    return thumb;
  }

  // Story Universe uses no unfiltered album list, cached URLs, filenames
  // or account information. These transactions never unlock private photos.
  function usableStill(p) {
    return p&&!p.priv&&!p.del&&!p.raw&&!p.video&&typeof p.id==='string'&&
      /^[a-zA-Z0-9_-]{1,120}$/.test(p.id)&&Number.isSafeInteger(p.mt)&&p.mt>0&&
      Number.isInteger(p.w)&&Number.isInteger(p.h)&&p.w>0&&p.h>0&&p.w*p.h<=24000000;
  }
  function raster(b,max){
    return b instanceof Blob&&b.size>0&&b.size<=max&&/^image\/(png|jpeg|webp|avif)$/i.test(b.type);
  }
  async function stillPage(before='') {
    const items=[];
    let next='';
    await tx(['photos','blobs'],'readonly', t=>{
      const req=t.objectStore('photos').openCursor(before?IDBKeyRange.upperBound(before,true):null,'prev');
      req.onsuccess=()=>{
        const cur=req.result,p=cur?.value;
        if(!cur)return;
        if(!usableStill(p)){cur.continue();return;}
        const get=t.objectStore('blobs').get('t:'+p.id);
        get.onsuccess=()=>{
          const value=material(get.result);
          if(raster(value,1024*1024)){
            if(items.length===12){next=items.at(-1).id;return;}
            items.push({id:p.id,mt:p.mt,w:p.w,h:p.h,thumb:value});
          }
          cur.continue();
        };
      };
    });
    return {items,next};
  }
  async function stillSource(id,mt) {
    let result=null;
    await tx(['photos','blobs'],'readonly',t=>{
      const req=t.objectStore('photos').get(id);
      req.onsuccess=()=>{
        const p=req.result;
        if(!usableStill(p)||p.id!==id||p.mt!==mt)return;
        const get=t.objectStore('blobs').get((p.edited?'e:':'o:')+id);
        get.onsuccess=()=>{const value=material(get.result);if(raster(value,12*1024*1024))result=value;};
      };
    });
    return result;
  }

  window.WarmthAlbum = {
    stillPage: stillPage, stillSource: stillSource,
    archiveThumb: archiveThumb, all: all, byId: byId, markViewed: markViewed, add: add, put: put, patch: patch, url: url, blob: blob, fullBlob: fullBlob, saveEdit: saveEdit, replaceImage: replaceImage, revert: revert,
    trash: trash, restore: restore, destroy: destroy, albums: albums, saveAlbums: saveAlbums, mkAlbum: mkAlbum, prefs: prefs, setPrefs: setPrefs,
    hasLock: hasLock, setLock: setLock, unlock: unlock, cancelUnlock: cancelUnlock, lock: lock, isUnlocked: function () { return unlocked; },
    addRemote: addRemote, kv: kv, bioAvailable: bioAvailable, bioOn: bioOn, bioEnroll: bioEnroll, bioOff: bioOff, bioUnlock: bioUnlock,
    on: on, ham: ham, loadImg: loadImg, canvasBlob: canvasBlob, usage: usage, KEEP_DEL: KEEP_DEL, DAY: DAY
  };
})();
