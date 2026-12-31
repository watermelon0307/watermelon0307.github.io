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
    rows.forEach(function (p, i) { positions.set(p.id, i); if(!seen.has(p))remember(p); });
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
      cache?.filter(p=>p.priv).forEach(p=>forget(p.id));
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
    if (what === 'photos'||what === 'albums'||what === 'prefs') {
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


  // A storage event is a refresh hint. It is not a lock: another tab
  // may still be asleep when an edit is committed. Check the version
  // that the user saw against IndexedDB inside the writing transaction.
  const seen=new WeakMap();
  function stamp(p) {
    return p ? JSON.stringify([p.id,p.mt||0,!!p.priv,p.del||0,p.edited||0,p.osha||'',p.esha||'']) : '';
  }
  function remember(p) { seen.set(p,stamp(p));return p; }
  function version(p) { return p&&seen.get(p)||stamp(p); }
  function current() { return window.YWIdn?.isCurrent?.()!==false; }
  function changed(msg='照片已變更或上鎖。請重新查看後再試。') {
    return Object.assign(new Error(msg),{code:'ALBUM_CHANGED'});
  }
  function check(test,msg) { if(!test)throw changed(msg); }
  function sameLock(a,b) {
    return a?.h===b?.h&&a?.s===b?.s&&a?.bio?.id===b?.bio?.id;
  }
  function readable(p,record) {
    return !!p&&current()&&(!p.priv||!!(unlocked&&record?.h&&sameLock(record,kvc.lock)));
  }
  function afterChange() {
    stale=true;
    reading=null;
    emit('external');
  }
  function applyRows(rows) {
    if(cache)for(const p of rows){
      const i=position(p.id);
      if(i===undefined){positions.set(p.id,cache.length);cache.push(remember(p));}
      else {
        const old=cache[i];
        for(const k of Object.keys(old))if(!Object.hasOwn(p,k))delete old[k];
        remember(Object.assign(old,p));
      }
      forget(p.id);
    }
    emit('photos');
  }

  // The callback runs synchronously while all stores are still active.
  // No cache mutation or notification is allowed before oncomplete.
  async function guarded(stores,mode,keys,work) {
    let result,reason;
    try{
      await tx(stores,mode,t=>{
        const kv=t.objectStore('kv'),meta=Object.create(null);
        let remaining=keys.length;
        function step(fn){
          try{check(current(),'已切換身分。請重新開啟相簿。');fn();}
          catch(e){if(!reason){reason=e;try{t.abort();}catch{}}}
        }
        function get(store,id,fn){
          const group=t.objectStore(store);
          const req=id===undefined?group.getAll():group.get(id);
          req.onsuccess=()=>step(()=>fn(req.result));
        }
        for(const key of keys){
          const req=kv.get(key);
          req.onsuccess=()=>step(()=>{
            meta[key]=req.result;
            if(!--remaining)work(t,get,meta,value=>{result=value;});
          });
        }
      });
      return result;
    }catch(e){
      if(mode==='readwrite')afterChange();
      throw reason||e;
    }
  }
  const unique=ids=>[...new Set([].concat(ids))];
  const nextTime=old=>Math.max(Date.now(),Number(old?.mt||0)+1);

  async function writeMeta(input,edit) {
    const changes=new Map();
    if(edit){
      if(!cache)await all();
      for(const id of unique(input)){
        const ref=byId(id);
        check(ref);
        changes.set(id,{expected:version(ref)});
      }
    }else{
      for(const p of [].concat(input)){
        check(p&&typeof p.id==='string'&&!!p.id);
        changes.set(p.id,{expected:version(p),value:structuredClone(p),ref:p});
      }
    }
    if(!changes.size)return [];
    if(!cache)await all();
    const items=[...changes];
    const rows=await guarded(['photos','kv'],'readwrite',['lock','gone'],(t,get,meta,done)=>{
      const photos=t.objectStore('photos'),out=[];
      items.forEach(([id,{expected,value}],i)=>get('photos',id,old=>{
        if(old)check(readable(old,meta.lock)&&stamp(old)===expected);
        else check(value&&!value.mt&&!meta.gone?.[id]);
        const row=norm(value||old);
        if(edit){
          const result=edit(row);
          check(!result?.then,'請完成編輯後再儲存');
        }
        check(row.id===id);
        if(value&&old){
          // A view is activity, not a metadata revision. Do not roll it
          // back from a stale form. Clearing it goes through patch().
          if(old.viewed)row.viewed=old.viewed;
          else delete row.viewed;
        }
        row.mt=nextTime(old);
        photos.put(row);
        out[i]=row;
        done(out);
      }));
    });
    for(const [i,[,{ref}]] of items.entries())if(ref){
      // A legacy caller may reuse a detached object for the next edit.
      if(Object.isExtensible(ref)){ref.mt=rows[i].mt;remember(ref);}
    }
    applyRows(rows);
    return rows.map(p=>byId(p.id)||p);
  }
  function put(list) { return writeMeta(list); }
  function patch(ids,fn) { return writeMeta(ids,fn); }

  // 僅合併瀏覽時間。另一個畫面可能剛好上鎖、移除或更新了這一張，
  // 不得把檢視器尚未刷新的整份舊資料寫回去。
  async function markViewed(id) {
    const now=Date.now(),expected=version(byId(id));
    const saved=await guarded(['photos','kv'],'readwrite',['lock'],(t,get,meta,done)=>{
      get('photos',id,p=>{
        if(!readable(p,meta.lock)||p.del||stamp(p)!==expected)return;
        p.viewed=now;
        t.objectStore('photos').put(p);
        done(true);
      });
    });
    if(!saved)return false;
    const row=byId(id);
    if(row&&version(row)===expected)row.viewed=now;
    emit('viewed');
    return true;
  }

  // ---------- 圖檔 ----------
  var urls = Object.create(null);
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

  // Even a cached object URL must be re-authorized. It must match the
  // currently displayed revision before it is returned to a caller.
  async function authorizedMedia(id,keys,which,expected=version(byId(id)),transient=false) {
    const key=!transient&&which&&which+':'+id;
    const data=await guarded(['photos','blobs','kv'],'readonly',['lock'],(_t,get,meta,done)=>{
      get('photos',id,p=>{
        if(!readable(p,meta.lock)||(expected&&expected!==stamp(p))||p.del&&(!which||!expected))return;
        const rev=stamp(p);
        if(key&&urls[key]?.rev===rev){done({p,value:urls[key].href,record:meta.lock});return;}
        function read(i){
          get('blobs',keys[i]+':'+id,item=>{
            if(!item&&i<keys.length-1){read(i+1);return;}
            done({p,value:material(item),record:meta.lock});
          });
        }
        read(0);
      });
    });
    if(!data||!readable(data.p,data.record)){
      forget(id);
      return which?'':null;
    }
    if(transient) {
      const visible=byId(id);
      return visible && expected===version(visible) && readable(visible,data.record) ? data.value : null;
    }
    if(!which)return data.value;
    if(!data.value)return '';
    if(typeof data.value==='string')return urls[key]?.href===data.value?data.value:'';
    const rev=stamp(data.p);
    if(urls[key]?.rev!==rev){
      if(urls[key])URL.revokeObjectURL(urls[key].href);
      urls[key]={href:URL.createObjectURL(data.value),rev};
    }
    return urls[key].href;
  }
  // The storage event may still be in the other renderer's queue. Validate
  // a whole travel page in one read, without releasing private rows or blobs.
  async function travelLinks(ids) {
    const visible=new Set(),keys=unique(ids);
    if(!keys.length)return visible;
    await guarded(['photos','kv'],'readonly',['gone'],(_t,get,meta)=>{
      for(const id of keys){
        if(typeof id!=='string'||!id||meta.gone?.[id])continue;
        get('photos',id,p=>{
          if(p?.id===id&&p.src==='travel'&&!p.del&&!p.priv)visible.add(id);
        });
      }
    });
    check(current());
    return visible;
  }

  // Capture the exact rows when a user starts an action. Recheck after
  // each conversion, confirmation or file picker, before releasing bytes.
  function permission(ids) {
    const expected=new Map(unique(ids).map(id=>[id,version(byId(id))]));
    const session=verification;
    async function verify(subset){
      const list=subset===undefined?[...expected.keys()]:unique(subset);
      check(list.length>0);
      await guarded(['photos','kv'],'readonly',['lock'],(_t,get,meta)=>{
        for(const id of list)get('photos',id,p=>{
          check(readable(p,meta.lock)&&!p.del&&expected.get(id)===stamp(p));
          if(p.priv)check(verification===session);
        });
      });
      check(current()&&list.every(id=>expected.get(id)===version(byId(id))&&
        (!byId(id)?.priv||unlocked&&verification===session)));
    }
    return verify;
  }
  function blob(key){
    if(!/^[ote]:.+/.test(key))return Promise.resolve(null);
    return authorizedMedia(key.slice(2),[key[0]]);
  }
  function mediaKeys(which) {
    return which==='t'?['t','e','o']:which==='f'?['e','o']:['o'];
  }
  function url(id,which='t') {
    return authorizedMedia(id,mediaKeys(which),which);
  }
  // Scoped previews use the same locked, revision-checked read. The
  // view owns and revokes its temporary URL when the tile leaves the DOM.
  function previewBlob(id,which='t') {
    if(!byId(id) || !['t','f','o'].includes(which))return Promise.resolve(null);
    return authorizedMedia(id,mediaKeys(which),which,version(byId(id)),true);
  }
  function fullBlob(id) { return authorizedMedia(id,['e','o']); }
  function forget(id) {
    for(const w of ['t','f','o']){
      const k=w+':'+id;
      if(urls[k]){URL.revokeObjectURL(urls[k].href);delete urls[k];}
    }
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
  async function commitMedia(id,parts,change,opts={}){
    async function write(values){
      return guarded(['photos','blobs','kv'],'readwrite',['gone','lock','prefs'],(t,get,meta,done)=>{
        const photos=t.objectStore('photos'),blobs=t.objectStore('blobs');
        const save=()=>get('photos',id,old=>{
          if(opts.source?.access)check(opts.source.access(meta.lock));
          if(!old)check(!meta.gone?.[id]);
          if(opts.remote){
            check(opts.remote.guard(meta.prefs)&&stamp(old)===opts.remote.expected);
            check((!old?.priv||opts.remote.private)&&(!old?.priv||meta.prefs?.cloudPriv));
          }else if(old)check(readable(old,meta.lock));
          const next=change(old);
          if(next&&old&&!opts.remote&&Object.hasOwn(parts,'e')){delete next.esha;delete next.ev;}
          check(next&&next.id===id&&(!old?.priv||next.priv));
          for(const [k,v] of Object.entries(values)){
            if(v)blobs.put(v,k+':'+id);
            else blobs.delete(k+':'+id);
          }
          photos.put(next);
          done(next);
        });
        if(opts.source)get('photos',opts.source.id,p=>{
          check(readable(p,meta.lock)&&!p.del&&stamp(p)===opts.source.expected);
          if(opts.source.access)check(p.priv&&opts.source.access(meta.lock));
          save();
        });
        else save();
      });
    }
    let next;
    // Reverting an edit updates only the small thumbnail. WebKit private
    // stores can leave the transaction pending on a Blob write after a
    // reload. Use the existing byte format here. The original remains
    // untouched and large media need no additional in-memory copy.
    if(preferBuffer || parts.t && !parts.o && !parts.e)
      next=await write(await encodeMedia(parts));
    else{
      try{next=await write(parts);}
      catch(e){
        if(e.name!=='DataCloneError'&&!(e.name==='UnknownError'&&/blob|file data/i.test(e.message)))throw e;
        next=await write(await encodeMedia(parts));
        preferBuffer=true;
      }
    }
    applyRows([next]);
    return byId(id)||next;
  }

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
  function add(b, meta,source,allowed) {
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
      // A virtual scene can close while decoding a thumbnail. Recheck
      // its grant inside the IDB transaction before storing either blob.
      return commitMedia(p.id,{o:b,t:d.thumb},old=>{
        if(allowed)check(allowed()===true);
        return old?null:p;
      },{source});
    });
  }
  // Explicitly copy only the visible media to the ordinary gallery.
  // Leave the private source, previous backups and personal notes alone.
  function prepareVisibleCopy(p){
    check(p?.priv&&!p.del&&version(p)===version(byId(p.id)));
    const id=p.id,access=historyAccess(),expected=version(p),verify=permission([id]);
    return async()=>{
      await verify();
      const media=await fullBlob(id);
      check(media);
      await verify();
      return add(media,{name:'一般相簿副本',src:'copy'},{id,expected,access:access.valid});
    };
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
      return add(b,m,{id,expected:version(p)});
    }
    const expected=version(p),mt=p.mt,d=await derive(b);
    if(!d.thumb)throw Error('無法建立縮圖');
    return [await commitMedia(id,{e:b,t:d.thumb},old=>{
      if(!old||old.del||old.priv&&!unlocked||stamp(old)!==expected)return null;
      return {...old,edited:(old.edited||0)+1,mt:Math.max(Date.now(),(mt||0)+1)};
    })];
  }
  async function revert(id){
    const p=byId(id);
    if(!p)return;
    const expected=version(p),mt=p.mt,o=await blob('o:'+id);
    if(!o)throw Error('找不到原圖');
    const d=p.video?null:await derive(o);
    return [await commitMedia(id,{e:null,t:d&&d.thumb},old=>{
      if(!old||old.del||old.priv&&!unlocked||stamp(old)!==expected)return null;
      return {...old,edited:0,mt:Math.max(Date.now(),(mt||0)+1)};
    })];
  }

  // ---------- 刪除：先進「最近刪除」，30 天後才真的刪 ----------
  function trash(ids) { var now = Date.now(); return patch(ids, function (p) { p.del = now; }); }
  function restore(ids) { return patch(ids, function (p) { delete p.del; }); }

  async function destroy(ids,remote=false) {
    ids=unique(ids);
    if(!ids.length)return;
    if(!cache)await all();
    const source=remote?.expected||new Map(ids.map(id=>[id,version(byId(id))]));
    await guarded(['photos','blobs','kv'],'readwrite',['gone','lock','prefs'],(t,get,meta)=>{
      const b=t.objectStore('blobs'),s=t.objectStore('photos'),kv=t.objectStore('kv');
      const gone=meta.gone||{};
      let todo=ids.length;
      for(const id of ids)get('photos',id,p=>{
        check(p&&stamp(p)===source.get(id));
        check(!!remote?.expected||p.del,'只能永久刪除仍在最近刪除的照片');
        if(remote?.purge)check(p.del&&Date.now()-p.del>KEEP_DEL);
        else if(remote?.expected){
          check(remote.guard?.(meta.prefs,p)&&(!p.priv||meta.prefs?.cloudPriv));
        }else check(readable(p,meta.lock));
        if(!remote?.expected)gone[id]=nextTime(p);
        s.delete(id);
        for(const key of ['o','e','t'])b.delete(key+':'+id);
        if(!--todo)kv.put(gone,'gone');
      });
    });
    delete kvc.gone;
    if(cache){
      const gone=new Set(ids);
      indexRows(cache.filter(p=>!gone.has(p.id)));
    }
    ids.forEach(forget);
    emit('photos');
  }
  function purge() {
    const ids=(cache||[]).filter(p=>p.del&&Date.now()-p.del>KEEP_DEL).map(p=>p.id);
    if(ids.length)destroy(ids,{purge:true}).catch(()=>{ /* Retry next open, never discard an updated item. */ });
  }

  // Cloud writes use the same stores as the viewer. The manifest never
  // reads live cache objects, PIN data, biometric IDs or viewer sessions.
  const cloudKeys=['prefs','gone','goneA','albums','albumsAt','albumBase'];
  const mediaKey=(batch,id)=>'stage:'+batch+':'+id;
  function takeSnapshot(t,meta,done){
    const req=t.objectStore('photos').getAll();
    req.onsuccess=()=>done({
      photos:req.result,albums:meta.albums||[],albumsAt:meta.albumsAt||0,
      gone:meta.gone||{},goneA:meta.goneA||{},base:meta.albumBase||null
    });
  }
  function cloudSnapshot(guard){
    return guarded(['kv','photos'],'readonly',cloudKeys,(t,_get,meta,done)=>{
      check(guard(meta.prefs));
      takeSnapshot(t,meta,done);
    });
  }
  function digestState(snapshot){
    return JSON.stringify([snapshot.photos.map(stamp),snapshot.gone,snapshot.goneA,
      snapshot.albums,snapshot.albumsAt,snapshot.base]);
  }
  async function cloudValidate(guard,before){
    check(digestState(await cloudSnapshot(guard))===digestState(before));
  }
  // Checks are repeated after conversions and immediately before sending.
  function cloudSource(guard,expected,read=true){
    return guarded(['kv','photos',...(read?['blobs']:[])],'readonly',['prefs'],(_t,get,meta,done)=>{
      get('photos',expected.id,p=>{
        check(guard(meta.prefs)&&p&&stamp(p)===stamp(expected)&&(!p.priv||meta.prefs.cloudPriv));
        if(!read){done(true);return;}
        get('blobs','o:'+p.id,original=>{
          const o=material(original);
          check(o instanceof Blob&&o.size>0,'找不到原圖，未更新雲端');
          if(!p.edited){done({o});return;}
          get('blobs','e:'+p.id,edited=>{
            const e=material(edited);
            check(e instanceof Blob&&e.size>0,'找不到編輯過的圖片，未更新雲端');
            done({o,e});
          });
        });
      });
    });
  }
  // Raw parts stay invisible until the entire local merge commits. Bytes
  // work on WebKit versions which cannot persist Blob in IndexedDB.
  async function stageCloud(batch,id,o,e,guard,priv){
    check(o?.size>0);
    const d=VIDEO.test(o.type||'')?null:await derive(e||o).catch(()=>null);
    const parts=await encodeMedia({o,e:e||null,t:d?.thumb||null});
    return guarded(['kv','blobs'],'readwrite',['prefs'],(t,_get,meta)=>{
      check(guard(meta.prefs)&&(!priv||meta.prefs.cloudPriv));
      t.objectStore('blobs').add(parts,mediaKey(batch,id));
    });
  }
  async function discardStaged(batch){
    await tx('blobs','readwrite',t=>{
      const store=t.objectStore('blobs'),pre=mediaKey(batch,'');
      store.delete(IDBKeyRange.bound(pre,pre+'\uffff'));
    });
  }
  async function cleanStaged(){
    const cutoff=Date.now()-86400000;
    if(cutoff>1e12)await tx('blobs','readwrite',t=>{
      t.objectStore('blobs').delete(IDBKeyRange.bound('stage:','stage:'+cutoff+':'));
    });
  }
  // Viewing a private historical record needs the same unlocked session
  // from selection to commit. Automatic backup uses separate consent.
  function historyAccess(){
    const session=verification,open=unlocked;
    const valid=record=>open&&session===verification&&readable({priv:true},record);
    return {valid,check:async()=>open&&valid(await readLock())};
  }
  async function applyCloud(guard,before,plan,batch){
    let touched=false;
    await guarded(['kv','photos','blobs'],'readwrite',[...cloudKeys,'lock'],(t,get,meta)=>{
      check(guard(meta.prefs)&&(!plan.historyConsent||plan.historyConsent(meta.lock)));
      const kv=t.objectStore('kv'),photos=t.objectStore('photos'),media=t.objectStore('blobs');
      get('photos',undefined,rows=>{
        const currentState={
          photos:rows,albums:meta.albums||[],albumsAt:meta.albumsAt||0,
          gone:meta.gone||{},goneA:meta.goneA||{},base:meta.albumBase||null
        };
        check(current()&&guard(meta.prefs)&&digestState(currentState)===digestState(before));
        if(plan.historyConsent)check(plan.historyConsent(meta.lock));
        const local=new Map(currentState.photos.map(p=>[p.id,p]));
        for(const item of plan.changes){
          const p=norm(item.photo),old=local.get(p.id);
          check(!old?.priv||p.priv);
          if(old?.viewed)p.viewed=old.viewed;
          else delete p.viewed;
          if(item.staged){
            check(!p.priv||meta.prefs.cloudPriv);
            const key=mediaKey(batch,p.id);
            get('blobs',key,parts=>{
              check(parts?.o&&!!parts.e===!!p.edited&&guard(meta.prefs));
              if(plan.historyConsent)check(plan.historyConsent(meta.lock));
              for(const name of ['o','e','t']){
                const dest=name+':'+p.id;
                if(parts[name])media.put(parts[name],dest);
                else media.delete(dest);
              }
              media.delete(key);
            });
          }else check(old);
          photos.put(p);
          touched=true;
        }
        for(const k of ['albums','albumsAt','goneA','gone']){
          if(plan[k]!==undefined&&JSON.stringify(plan[k])!==JSON.stringify(currentState[k])){
            kv.put(plan[k],k);touched=true;
          }
        }
        if(plan.base)kv.put(plan.base,'albumBase');
        if(plan.at)kv.put({...meta.prefs,cloudAt:plan.at},'prefs');
      });
    });
    if(touched){
      for(const x of plan.changes)forget(x.photo.id);
      try{localStorage.setItem('warmth.album.changed',Date.now()+'-'+Math.random());}catch{}
      afterChange();
      await all();
    }
  }

  // ---------- kv：相冊、設定、密碼 ----------
  // Settings and albums can be changed by another window. Always get
  // fresh data. A failed read must never be interpreted as an empty set.
  const kvc={};
  async function kget(key,d){
    const data=await tx('kv','readonly',t=>wrap(t.objectStore('kv').get(key)));
    return data===undefined?d:data;
  }
  async function kset(k,v){
    check(!['lock','gone','goneA','albumsAt','prefs','albums','albumBase'].includes(k));
    await tx('kv','readwrite',t=>t.objectStore('kv').put(v,k));
    emit(k);
    return v;
  }
  const albumVersions=new WeakMap();
  let lastAlbums;
  const albumKey=list=>JSON.stringify(list||[]);
  function rememberAlbums(list){
    lastAlbums=albumKey(list);
    albumVersions.set(list,lastAlbums);
    return list;
  }
  async function albums(){
    const rows=await kget('albums',[]);
    check(Array.isArray(rows));
    return rememberAlbums(rows);
  }
  async function saveAlbums(list,remote){
    const seen=remote?.expected??albumVersions.get(list)??lastAlbums;
    const copy=structuredClone(list);
    await guarded(['kv'],'readwrite',['albums','albumsAt','goneA','prefs'],(t,_get,meta)=>{
      check(seen===albumKey(meta.albums),'相冊清單已變更，請重新選擇');
      const store=t.objectStore('kv'),gone=meta.goneA||{},old=meta.albums||[];
      const ids=new Set(copy.map(a=>a.id));
      const at=remote?.guard?remote.at:Math.max(Date.now(),Number(meta.albumsAt||0)+1);
      if(remote?.guard)check(remote.guard(meta.prefs)&&remote.prevAt===(meta.albumsAt||0));
      else for(const a of old)if(!ids.has(a.id))gone[a.id]=at;
      store.put(gone,'goneA');
      store.put(at,'albumsAt');
      store.put(copy,'albums');
    });
    rememberAlbums(copy);
    if(lastAlbums===albumKey(list))albumVersions.set(list,lastAlbums);
    emit('albums');
    return list;
  }
  async function mkAlbum(n,extra){
    const list=await albums();
    const a=Object.assign({id:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,5),
      n:String(n||'新相冊').slice(0,30),parent:'',cover:'',style:'gallery',at:Date.now()},extra||{});
    list.push(a);
    await saveAlbums(list);
    return a;
  }
  async function prefs(){
    const p=await kget('prefs',{});
    check(p&&typeof p==='object');
    return p;
  }
  async function setPrefs(p,checkBefore){
    const value=await guarded(['kv'],'readwrite',['prefs','lock'],(t,_get,meta,done)=>{
      if(checkBefore)check(checkBefore(meta.prefs));
      if(p.cloudPriv===true&&meta.prefs?.cloudPriv!==true)
        check(readable({priv:true},meta.lock),'請先解鎖私密相冊，再開啟私密備份');
      const next={...meta.prefs,...p};
      t.objectStore('kv').put(next,'prefs');
      done(next);
    });
    emit('prefs');
    return value;
  }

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

  async function changeLock(before,after,attempt){
    await guarded(['kv'],'readwrite',['lock'],(t,_get,meta)=>{
      check(verification===attempt&&sameLock(before,meta.lock),'密碼設定已變更，請重新解鎖');
      if(before?.h)check(unlocked&&sameLock(before,kvc.lock),'請先輸入原密碼');
      t.objectStore('kv').put(after,'lock');
    });
    kvc.lock=after;
    try{localStorage.setItem('warmth.album.lockChanged',Date.now()+'-'+Math.random());}catch{}
    return verification===attempt;
  }
  async function setLock(pin) {
    const attempt=++verification,before=await readLock();
    if(before?.h&&!unlocked)throw Error('請先輸入原密碼');
    if(!window.crypto?.subtle)throw Error('此環境無法安全設定密碼');
    const salt=b64u(rnd(16)),h=await hashPin(pin,salt);
    if(attempt!==verification)return false;
    const record={h,s:salt,at:Date.now()};
    if(!await changeLock(before,record,attempt))return false;
    unlocked=true;
    emit('lock');
    return record;
  }
  async function finishUnlock(attempt,l,ok){
    if(attempt!==verification)return false;
    const fresh=await readLock();
    if(attempt!==verification)return false;
    unlocked=!!ok&&current()&&sameLock(l,fresh);
    if(unlocked)kvc.lock=fresh;
    return unlocked;
  }
  async function unlock(pin) {
    const attempt=++verification,l=await readLock();
    if(!l?.h||attempt!==verification)return false;
    const h=await hashPin(pin,l.s);
    return finishUnlock(attempt,l,h===l.h);
  }
  function cancelUnlock() { verification++; }
  function lock() { cancelUnlock(); unlocked=false;cache?.filter(p=>p.priv).forEach(p=>forget(p.id));emit('lock'); }

  /** 從雲端拿回來的一張：照原本的 id 與資料存進來（o＝原圖、e＝編輯後，可以沒有） */
  function addRemote(meta, o, e,remote) {
    var src = e || o, isVid = /^video\//.test(meta.type || (o && o.type) || '');
    var mk = isVid ? Promise.resolve(null) : derive(src).catch(function () { return null; });
    return all().then(function () { return mk; }).then(function (d) {
      var p = norm(JSON.parse(JSON.stringify(meta)));
      if (d) { p.w = p.w || d.w; p.h = p.h || d.h; p.hash = p.hash || d.hash; p.col = p.col || d.col; p.raw = false; }
      const parts={e:e||null,t:d&&d.thumb};
      if(o)parts.o=o;
      if(e&&!p.edited)p.edited=1;
      if(!e)p.edited=0;
      return commitMedia(p.id,parts,old=>old&&(old.mt||0)>=(p.mt||0)?null:p,{remote});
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
    const attempt=++verification;
    return readLock().then(function (l) {
      if (!l || !l.h) throw new Error('先設定密碼，再開啟生物辨識');
      return navigator.credentials.create({ publicKey: {
        rp: { name: '餘溫相簿' }, user: { id: rnd(16), name: 'warmth-album', displayName: '私密相冊' }, challenge: rnd(32),
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
        authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' }, timeout: 60000, attestation: 'none'
      } }).then(function (c) {
        if (!c) throw new Error('沒有完成');
        return changeLock(l,{...l,bio:{ id:b64u(c.rawId),at:Date.now() }},attempt);
      });
    });
  }
  async function bioOff() {
    const attempt=++verification,l=await readLock();
    if(!l?.bio)return;
    const next={...l};
    delete next.bio;
    return changeLock(l,next,attempt);
  }
  function bioUnlock() {
    var attempt = ++verification,before;
    return readLock().then(function (l) {
      before=l;
      if (attempt !== verification) return null;
      if (!l || !l.bio) throw new Error('還沒開啟生物辨識');
      return navigator.credentials.get({ publicKey: { challenge: rnd(32), allowCredentials: [{ type: 'public-key', id: unb64u(l.bio.id) }], userVerification: 'required', timeout: 60000 } });
    }).then(function (a) {
      if (attempt !== verification) return false;
      var ad = a && a.response && a.response.authenticatorData ? new Uint8Array(a.response.authenticatorData) : null;
      return finishUnlock(attempt,before,!!(ad && ad.length > 32 && (ad[32] & 0x05) === 0x05));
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
    return current()?thumb:null;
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
    return current()?{items,next}:{items:[],next:''};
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
    return current()?result:null;
  }

  window.WarmthAlbum = {
    recheck:afterChange,permission,travelLinks,prepareVisibleCopy, cloud:{historyAccess,snapshot:cloudSnapshot,validate:cloudValidate,source:cloudSource,stage:stageCloud,
      discard:discardStaged,clean:cleanStaged,apply:applyCloud,stamp}, stillPage: stillPage, stillSource: stillSource,
    archiveThumb: archiveThumb, all: all, byId: byId, markViewed: markViewed, add: add, put: put, patch: patch, url: url, previewBlob: previewBlob, blob: blob, fullBlob: fullBlob, saveEdit: saveEdit, replaceImage: replaceImage, revert: revert,
    trash: trash, restore: restore, destroy: destroy, albums: albums, saveAlbums: saveAlbums, mkAlbum: mkAlbum, prefs: prefs, setPrefs: setPrefs,
    hasLock: hasLock, setLock: setLock, unlock: unlock, cancelUnlock: cancelUnlock, lock: lock, isUnlocked: function () { return unlocked; },
    addRemote: addRemote, kv: kv, bioAvailable: bioAvailable, bioOn: bioOn, bioEnroll: bioEnroll, bioOff: bioOff, bioUnlock: bioUnlock,
    on: on, ham: ham, loadImg: loadImg, canvasBlob: canvasBlob, usage: usage, KEEP_DEL: KEEP_DEL, DAY: DAY
  };
})();
