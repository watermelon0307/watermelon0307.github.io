/* 餘溫 WARMTH · 使用者自己導入的形象（window.YWAvatars）
   使用者把 Live2D（zip 或整個資料夾）或 VRM（.vrm）放進來，存在這台裝置的 IndexedDB，再綁到某位角色；
   視訊通話（最上層的 yw-call-avatar.js）和「形象」頁（os/Avatar.html）都用這一份。

   ── 存在哪裡 ──
   IndexedDB「warmth-avatars」（有多重身分時 yw-idn.js 會自動換成每個身分自己的資料庫）
     meta：{ id, kind:'live2d'|'vrm', name, size, at, thumb（小縮圖 dataURL）, info:{ 表情、動作、作者、授權… }, warn:[…] }
     data：{ id, settings（清過的 model3.json）, files:[{ p 路徑, t 類型, b ArrayBuffer }] }   ← Live2D
           { id, buf: ArrayBuffer }                                                    ← VRM
           { id:'bg:<角色 id>', buf, type }                                             ← 自己選的通話背景圖
   綁定放 localStorage「warmth.avatar.bind」（小、同步讀得到，通話一接通就知道要不要換形象）：
     { 角色 id: { model, kind, framing:'face'|'half'|'full', x, y, scale, bg, map:{ 情緒: 表情名 }, at } }
     沒有這一筆＝用內建（角色本來的 Live2D，沒有就是頭像）。

   ── 為什麼存 ArrayBuffer 不存 Blob ──
   舊的 Safari 在 IndexedDB 存 Blob 會失敗或讀回來是壞的；ArrayBuffer 每個瀏覽器都穩。

   ── 上限 ──
   單一檔案（zip、.vrm）300MB；zip 只解開模型用得到的檔（json、moc3、圖片），加起來 600MB、最多 3000 個檔（防止惡意的壓縮炸彈把手機塞爆）。
   工程檔、影片、音效這些不解開，所以 300MB 的 zip 裡放了一堆別的東西也匯得進來。 */
(function (root) {
  'use strict';
  if (root.YWAvatars) return;

  var SELF = (document.currentScript && document.currentScript.src) || location.href;
  var OS = SELF.replace(/[^/]*$/, '');
  var DB_NAME = 'warmth-avatars', DB_VER = 1;
  var BIND_KEY = 'warmth.avatar.bind';
  var MB = 1024 * 1024;
  var LIMIT = { file: 300 * MB, unzipped: 600 * MB, files: 3000 };
  // 模型會用到的檔：其他（.cmo3、.psd、影片、音效…）不解開、不讀，省記憶體
  var USEFUL = /\.(json|moc3|moc|png|jpe?g|webp|vrm|zip|cmo3|can3|pmx|pmd|fbx|obj|glb|gltf)$/i;
  var HEAVY = /\.(cmo3|can3|pmx|pmd|fbx|obj|glb|gltf|vrm|zip)$/i;   // 只用來判斷「這是什麼」，不需要內容

  // ───────── 錯誤：一律說人話 ─────────
  function AvatarError(code, msg, detail) { var e = new Error(msg); e.code = code; e.detail = detail || ''; e.human = true; return e; }
  function mb(n) {
    if (n>0 && n<MB/10) return Math.ceil(n/1024)+'KB';
    return (n / MB).toFixed(n < 10 * MB ? 1 : 0) + 'MB';
  }

  // ───────── IndexedDB ─────────
  var dbP = null;
  function db() {
    if (dbP) return dbP;
    dbP = new Promise(function (res, rej) {
      if (!root.indexedDB) { rej(AvatarError('nodb', '這個瀏覽器不能存模型（沒有 IndexedDB，可能是無痕模式）')); return; }
      var rq;
      try { rq = indexedDB.open(DB_NAME, DB_VER); } catch (e) { rej(AvatarError('nodb', '這個瀏覽器不讓網頁存資料（可能是無痕模式）')); return; }
      rq.onupgradeneeded = function () {
        var d = rq.result;
        if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('data')) d.createObjectStore('data', { keyPath: 'id' });
      };
      rq.onsuccess = function () {
        var d = rq.result;
        d.onversionchange = function () { try { d.close(); } catch (e) { /* 略過 */ } dbP = null; };
        res(d);
      };
      rq.onerror = function () { dbP = null; rej(AvatarError('nodb', '打不開這台裝置的模型資料庫：' + ((rq.error && rq.error.name) || '不明原因'))); };
      rq.onblocked = function () { /* 另一個分頁還開著舊版：等它關 */ };
    });
    return dbP;
  }
  function run(store, mode, fn) {
    return db().then(function (d) {
      return new Promise(function (res, rej) {
        var t, out;
        try { t = d.transaction(store, mode); } catch (e) { dbP = null; rej(e); return; }
        var stores = Array.isArray(store) ? store.map(function (n) { return t.objectStore(n); }) : t.objectStore(store);
        try { out = fn(stores, t); } catch (e) { try { t.abort(); } catch {} rej(e); return; }
        t.oncomplete = function () { res(out && out.__rq ? out.__rq.result : out); };
        t.onerror = function () { rej(quota(t.error)); };
        t.onabort = function () { rej(quota(t.error)); };
      });
    });
  }
  function quota(err) {
    var n = err && err.name;
    if (n === 'QuotaExceededError') return AvatarError('quota', '這台裝置的儲存空間不夠了。刪掉用不到的模型，或清出一些手機空間再試。');
    return err || new Error('存取失敗');
  }
  function wrap(rq) { return { __rq: rq }; }

  function list(kind) {
    return run('meta', 'readonly', function (s) { return wrap(s.getAll()); }).then(function (all) {
      return (all || []).filter(function (m) { return !kind || m.kind === kind; }).sort(function (a, b) { return (b.at || 0) - (a.at || 0); });
    });
  }
  function get(id) { return run('meta', 'readonly', function (s) { return wrap(s.get(id)); }).then(function (m) { return m || null; }); }
  function data(id) { return run('data', 'readonly', function (s) { return wrap(s.get(id)); }).then(function (m) { return m || null; }); }
  function save(meta, dat) {
    return run(['meta', 'data'], 'readwrite', function (s) { s[0].put(meta); s[1].put(dat); return meta; }).then(function () { ping(); return meta; });
  }
  function patchMeta(id, patch) {
    return run('meta', 'readwrite', function (s) {
      var rq = s.get(id);
      rq.onsuccess = function () { if (rq.result) s.put(Object.assign(rq.result, patch)); };
    }).then(function () { ping(); });
  }
  function removalPlan(id,all=rawBindings()) {
    if (!current() || !validId(id))throw AvatarError('lookChanged','身分已變更，請重新開啟形象。');
    const linked=Object.keys(all).filter(k=>all[k]?.model===id).sort();
    const roles=linked.filter(k=>belongs(k,all[k]));
    // Ignore slider changes. Adding, reassigning or unbinding an owner
    // after the confirmation sheet opened does require another review.
    const proof=JSON.stringify(linked.map(k=>[k,all[k].roleStamp,all[k].at]));
    return {id,roles,proof};
  }
  async function remove(id,expected) {
    const owner=root.YWIdn;
    const same=()=>owner===root.YWIdn && current();
    let count=0,prior,value,failure;
    try {
      if (!same() || !validId(id))throw AvatarError('lookChanged','請重新選擇模型。');
      await run(['meta','data'],'readwrite',(stores,tx)=>{
        const request=stores[0].get(id);
        const abort=error=>{
          failure=error;
          try {tx.abort();} catch {}
        };
        request.onsuccess=()=>{
          if (!request.result || !same() || expected &&
              (expected.id!==id || expected.name!==request.result.name)) {
            return abort(AvatarError('lookChanged','模型已變更，請重新確認。'));
          }
          // IndexedDB can still abort while handling its last request.
          // Do not commit either deletion when updating the links fails.
          stores[0].delete(id);
          const last=stores[1].delete(id);
          last.onsuccess=()=>{
            try {
              if (!same())throw AvatarError('lookChanged','身分已變更，請重新開啟形象。');
              prior=localStorage.getItem(BIND_KEY);
              const all=rawBindings(),plan=removalPlan(id,all);
              if (expected && (plan.proof!==expected.proof ||
                  JSON.stringify(plan.roles)!==JSON.stringify(expected.roles))) {
                throw AvatarError('lookChanged','使用這個模型的角色已變動，請重新確認。');
              }
              for (const k of Object.keys(all)) {
                if (all[k]?.model===id) {delete all[k];count++;}
              }
              if (!count)return;
              if (localStorage.getItem(BIND_KEY)!==prior)throw AvatarError('lookChanged','設定已變更，請重新確認。');
              value=JSON.stringify(all);
              localStorage.setItem(BIND_KEY,value);
              if (localStorage.getItem(BIND_KEY)!==value)throw Error('storage');
            } catch (error) { abort(error); }
          };
        };
      });
    } catch (error) {
      // Never overwrite a newer edit from another window or account.
      if (value && same()) {
        try {
          if (localStorage.getItem(BIND_KEY)===value) localStorage.setItem(BIND_KEY,prior);
        } catch {
          throw AvatarError('lookStorage','模型仍在，但設定復原失敗。請重新檢查角色的形象。');
        }
      }
      const reason=failure||error;
      if (reason?.code==='lookChanged') throw reason;
      throw AvatarError('lookStorage','無法安全更新形象設定，已取消刪除。請檢查儲存空間後重試。');
    }
    ping();
    return count;
  }
  function usage() {
    return list().then(function (l) {
      var used = l.reduce(function (s, m) { return s + (m.size || 0); }, 0);
      var est = navigator.storage && navigator.storage.estimate ? navigator.storage.estimate().catch(function () { return null; }) : Promise.resolve(null);
      return est.then(function (e) { return { used: used, count: l.length, quota: e && e.quota || 0, all: e && e.usage || 0 }; });
    });
  }
  // 請瀏覽器不要在空間緊的時候自動清掉（不保證會答應）
  function persist() { try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {}); } catch (e) { /* 略過 */ } }

  // 同一頁的其他地方、別的分頁（storage 事件）都知道有變動
  function ping() {
    try { localStorage.setItem('warmth.avatar.rev', String(Date.now())); } catch (e) { /* 略過 */ }
    try { root.dispatchEvent(new CustomEvent('yw-avatars-changed')); } catch (e) { /* 略過 */ }
  }

  // ───────── 綁定 ─────────
  var DEF = { framing: 'half', x: 0, y: 0, scale: 1, bg: 'none', map: {} };
  const current=()=>!root.YWIdn || root.YWIdn.isCurrent();
  // The top-level save owns role identity. A stand-alone model viewer
  // has no authority over a signed-in user's role assignments.
  function host() {
    try {
      const top=root.top || root;
      if (!current())return null;
      if (top.YWRoleIdentity)return top.YWRoleIdentity;
      return (top.YWVecMemApp || top.YWDreamDB || top.__yuwenLocal) ? null : undefined;
    } catch { return null; }
  }
  function validId(cid) {
    return typeof cid==='string' && cid.length>0 && cid.length<=160 && !Object.hasOwn(Object.prototype,cid);
  }
  function ticket(cid,record) {
    if (!validId(cid))return null;
    const service=host();
    if (service===undefined)return record?.roleStamp!==undefined ? null : {scope:undefined,current:()=>host()===undefined};
    const access=service?.lease(cid);
    if(!access || (arguments.length>1 && !service.matches(access.scope,record)))return null;
    return {scope:access.scope,current:()=>host()===service && access.current()};
  }
  function belongs(cid,record) {
    if (!validId(cid) || !record) return false;
    const service=host();
    return service===undefined ? record.roleStamp===undefined : !!service?.owns(cid,record);
  }
  function rawBindings() {
    const raw=localStorage.getItem(BIND_KEY);
    const obj=raw===null ? {} : JSON.parse(raw);
    if(!obj || typeof obj!=='object' || Array.isArray(obj))throw AvatarError('lookStorage','讀不到形象設定。');
    return obj;
  }
  function bindings() {
    try {
      const rows=Object.entries(rawBindings()).filter(([id,b])=>validId(id) && b?.model &&
        (b.kind==='live2d' || b.kind==='vrm'));
      const service=host();
      return Object.fromEntries(service?.owned ? service.owned(rows) : rows.filter(([id,b])=>belongs(id,b)));
    } catch { return {}; }
  }
  function writeBind(all) {
    const value=JSON.stringify(all);
    localStorage.setItem(BIND_KEY,value);
    ok(localStorage.getItem(BIND_KEY)===value,'lookStorage');
    ping();
  }
  /** 角色 id → 綁定設定（沒綁＝null，用內建） */
  function binding(charId) {
    let b;
    try { b=rawBindings()[charId]; } catch { return null; }
    if (!b || !b.model || (b.kind !== 'live2d' && b.kind !== 'vrm') || !belongs(charId,b)) return null;
    return Object.assign({}, DEF, b, { map: Object.assign({}, b.map || {}) });
  }
  function bind(charId, meta, cfg) {
    const access=ticket(charId);
    if (!access || !meta) return null;
    const all=rawBindings(),old=belongs(charId,all[charId])?all[charId]:null,same=old?.model===meta.id;
    const keep=same?old:old?{bg:old.bg,framing:old.framing}:{};
    const b=Object.assign({},DEF,keep,cfg||{},{model:meta.id,kind:meta.kind,at:Date.now(),roleStamp:access.scope});
    b.legacyBackground=!!(old && (old.legacyBackground || (!old.roleStamp && old.bg==='image')));
    if (!same && meta.kind==='live2d' && meta.info?.expressions) b.map=guessMap(meta.info.expressions);
    if (!access.current())return null;
    all[charId]=b;
    writeBind(all);
    return binding(charId);
  }
  function update(charId, patch) {
    const all=rawBindings(),access=ticket(charId);
    if (!access || !belongs(charId,all[charId])) return null;
    const b=all[charId];
    const legacy=!!(b.legacyBackground || (!b.roleStamp && b.bg==='image'));
    all[charId]=Object.assign({},b,patch||{},{roleStamp:access.scope,legacyBackground:legacy});
    if (!access.current())return null;
    writeBind(all);
    return binding(charId);
  }
  function unbind(charId) {
    const all=rawBindings();
    if (belongs(charId,all[charId])) { delete all[charId]; writeBind(all); }
  }
  function boundTo(modelId) {
    const all=bindings();
    return Object.keys(all).filter(k=>all[k]?.model===modelId);
  }

  // 情緒 → 這個模型的哪個表情（猜不到的留空，形象頁可以自己選）
  var EMO_KEYS = ['happy', 'angry', 'sad', 'surprised', 'shy', 'relaxed', 'think'];
  var GUESS = {
    happy: /happy|smile|joy|laugh|glad|grin|fun|heart|笑|喜|開心|开心|高興|高兴|嬉|ニコ|わら/i,
    angry: /angry|anger|mad|rage|pout|annoy|怒|生氣|生气|ぷん|イラ/i,
    sad: /sad|cry|tear|sorrow|upset|哭|淚|泪|難過|难过|悲|涙|かなし/i,
    surprised: /surpri|shock|astonish|wow|amaze|驚|惊|吃驚|びっくり|おどろ/i,
    shy: /shy|blush|embarra|害羞|臉紅|脸红|照れ|赤面|てれ/i,
    relaxed: /relax|calm|sleep|tired|drowsy|daze|放鬆|放松|睏|困|眠|ねむ/i,
    think: /think|wonder|confus|doubt|question|疑|思考|困惑|考え|はてな/i
  };
  function guessMap(names) {
    var map = {}, used = {};
    EMO_KEYS.forEach(function (k) {
      for (var i = 0; i < names.length; i++) if (!used[names[i]] && GUESS[k].test(names[i])) { map[k] = names[i]; used[names[i]] = 1; return; }
    });
    return map;
  }

  // ───────── 讀檔 ─────────
  function readBuf(file) {
    if (file.arrayBuffer) return file.arrayBuffer();
    return new Promise(function (res, rej) { var r = new FileReader(); r.onload = function () { res(r.result); }; r.onerror = function () { rej(r.error); }; r.readAsArrayBuffer(file); });
  }
  var fflP = null;
  function fflate() {
    if (root.fflate) return Promise.resolve(root.fflate);
    if (fflP) return fflP;
    fflP = new Promise(function (res, rej) {
      var s = document.createElement('script'); s.src = new URL('../vendor/fflate/fflate.umd.js', OS).href;
      s.onload = function () { root.fflate ? res(root.fflate) : rej(new Error('fflate')); };
      s.onerror = function () { fflP = null; rej(AvatarError('net', '解壓縮工具載不下來，檢查一下網路再試')); };
      document.head.appendChild(s);
    });
    return fflP;
  }
  function norm(p) {
    p = String(p || '').replace(/\\/g, '/').replace(/^\.?\/+/, '');
    var out = [];
    p.split('/').forEach(function (seg) { if (!seg || seg === '.') return; if (seg === '..') out.pop(); else out.push(seg); });
    return out.join('/');
  }
  function junk(p) { return /(^|\/)(__MACOSX|\.DS_Store|Thumbs\.db|desktop\.ini)(\/|$)/i.test(p) || /(^|\/)\._/.test(p); }
  // 不是 UTF-8 存的 zip 檔名（日文 Windows 常見的 Shift-JIS、簡體的 GBK、繁體的 Big5）：fflate 會當成 latin1，這裡多做幾個解讀
  function nameVariants(name) {
    var out = [name];
    if (!/[\u0080-ÿ]/.test(name) || /[^\u0000-ÿ]/.test(name) || typeof TextDecoder !== 'function') return out;
    var bytes = new Uint8Array(name.length);
    for (var i = 0; i < name.length; i++) bytes[i] = name.charCodeAt(i);
    ['utf-8', 'shift_jis', 'gbk', 'big5'].forEach(function (enc) {
      try { var s = new TextDecoder(enc, { fatal: true }).decode(bytes); if (out.indexOf(s) < 0) out.push(s); } catch (e) { /* 這個編碼不對 */ }
    });
    return out;
  }
  function mimeOf(p) {
    var x = (p.match(/\.([a-z0-9]+)$/i) || [])[1]; x = x ? x.toLowerCase() : '';
    return { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', json: 'application/json', moc3: 'application/octet-stream' }[x] || 'application/octet-stream';
  }
  function emit(cb, step, p) { if (cb) try { cb({ step: step, p: p == null ? 0 : p }); } catch (e) { /* 略過 */ } }

  /** zip → [{ path, bytes }] */
  function unzipFile(file, onProgress) {
    return Promise.all([fflate(), readBuf(file)]).then(function (r) {
      var F = r[0], u8 = new Uint8Array(r[1]);
      if (!(u8[0] === 0x50 && u8[1] === 0x4B)) {
        if (u8[0] === 0x52 && u8[1] === 0x61 && u8[2] === 0x72) throw AvatarError('rar', '這是 RAR 壓縮檔，目前只認得 zip。請用電腦解開後重新壓成 zip，或直接選整個資料夾。');
        if (u8[0] === 0x37 && u8[1] === 0x7A) throw AvatarError('7z', '這是 7z 壓縮檔，目前只認得 zip。請用電腦解開後重新壓成 zip，或直接選整個資料夾。');
        throw AvatarError('notzip', '這個檔案不是 zip 壓縮檔（可能壞了或只下載了一半）。');
      }
      emit(onProgress, 'unzip', 0.1);
      var total = 0, count = 0, tooBig = false, tooMany = false, hints = [];
      return new Promise(function (res, rej) {
        F.unzip(u8, {
          filter: function (f) {
            if (junk(f.name) || /\/$/.test(f.name)) return false;
            if (!USEFUL.test(f.name)) return false;
            if (HEAVY.test(f.name)) { hints.push(norm(f.name)); return false; }
            count++; total += f.originalSize || 0;
            if (count > LIMIT.files) { tooMany = true; return false; }
            if (total > LIMIT.unzipped) { tooBig = true; return false; }
            return true;
          }
        }, function (err, out) {
          if (err) { rej(AvatarError('unzip', '壓縮檔解不開：' + (/encrypt|password/i.test(String(err.message)) ? '有設密碼的 zip 不支援' : '檔案可能壞了') + '。')); return; }
          if (tooBig) { rej(AvatarError('big', '解壓縮之後超過 ' + mb(LIMIT.unzipped) + '，太大了。把用不到的貼圖、動作拿掉再壓一次。')); return; }
          if (tooMany) { rej(AvatarError('many', '壓縮檔裡超過 ' + LIMIT.files + ' 個檔案，看起來不是單一個模型。')); return; }
          emit(onProgress, 'unzip', 1);
          res(Object.keys(out).map(function (k) { return { path: norm(k), bytes: out[k], names: nameVariants(norm(k)) }; }).concat(hints.map(function (h) { return { path: h, bytes: new Uint8Array(0), names: [h], hint: true }; })));
        });
      });
    });
  }
  /** 資料夾（input webkitdirectory 或拖進來的多個檔）→ [{ path, bytes }] */
  function readFolder(files, onProgress) {
    files = Array.prototype.slice.call(files).filter(function (f) { return !junk(f.webkitRelativePath || f.name); });
    // 只有一個 zip：當成 zip 處理
    if (files.length === 1 && /\.zip$/i.test(files[0].name)) return unzipFile(files[0], onProgress);
    var hints = files.filter(function (f) { return HEAVY.test(f.name); }).map(function (f) { var p = norm(f.webkitRelativePath || f.name); return { path: p, bytes: new Uint8Array(0), names: [p], hint: true }; });
    files = files.filter(function (f) { return USEFUL.test(f.name) && !HEAVY.test(f.name); });
    if (files.length > LIMIT.files) return Promise.reject(AvatarError('many', '資料夾裡超過 ' + LIMIT.files + ' 個檔案。請只選模型那一層的資料夾。'));
    var total = files.reduce(function (s, f) { return s + (f.size || 0); }, 0);
    if (total > LIMIT.unzipped) return Promise.reject(AvatarError('big', '這個資料夾有 ' + mb(total) + '，超過 ' + mb(LIMIT.unzipped) + '。請只選模型那一層，或拿掉用不到的檔案。'));
    var done = 0;
    return Promise.all(files.map(function (f) {
      return readBuf(f).then(function (b) { done++; emit(onProgress, 'read', done / files.length); var p = norm(f.webkitRelativePath || f.name); return { path: p, bytes: new Uint8Array(b), names: [p] }; });
    })).then(function (l) { return l.concat(hints); });
  }

  // ───────── Live2D ─────────
  function stripBOM(s) { return s.charCodeAt(0) === 0xFEFF ? s.slice(1) : s; }
  function txt(u8) { return stripBOM(new TextDecoder('utf-8').decode(u8)); }
  function base(p) { return p.split('/').pop(); }
  function dir(p) { var i = p.lastIndexOf('/'); return i < 0 ? '' : p.slice(0, i + 1); }
  function depth(p) { return p.split('/').length; }

  function pickModel3(entries) {
    var cands = entries.filter(function (e) { return /\.model3\.json$/i.test(e.path); }).sort(function (a, b) { return depth(a.path) - depth(b.path) || a.path.length - b.path.length; });
    if (cands.length) return cands;
    var has = function (re) { return entries.some(function (e) { return re.test(e.path); }); };
    if (has(/\.model\.json$/i) || has(/\.moc$/i)) throw AvatarError('cubism2', '這是 Cubism 2 的舊格式模型（.model.json／.moc），目前只支援 Cubism 3 以上（.model3.json＋.moc3）。可以用 Live2D Cubism Editor 開啟後重新輸出成 Cubism 3／4 的格式。');
    if (has(/\.vrm$/i)) throw AvatarError('isvrm', '裡面是 VRM 模型。請到「我的 VRM」那裡匯入 .vrm 檔。');
    if (has(/\.zip$/i)) throw AvatarError('nested', '壓縮檔裡面還有壓縮檔。請先解開裡面那個，或直接選它。');
    if (has(/\.moc3$/i)) throw AvatarError('nomodel3', '找到 .moc3，但缺少說明檔 .model3.json。輸出模型時要連同 model3.json 一起輸出（Cubism Editor 的「書き出し」會一起產生）。');
    if (has(/\.(cmo3|can3)$/i)) throw AvatarError('project', '這是 Cubism Editor 的工程檔（.cmo3／.can3），不能直接用。請在 Cubism Editor 裡「輸出給執行環境用的檔案」（moc3＋model3.json＋貼圖），再把輸出的資料夾壓成 zip。');
    if (has(/\.(pmx|pmd|fbx|obj|glb|gltf)$/i)) throw AvatarError('3d', '這看起來是 3D 模型（MMD／FBX／glb），不是 Live2D。3D 角色請轉成 VRM 後到「我的 VRM」匯入。');
    throw AvatarError('nomodel3', '找不到 Live2D 模型。需要一個 .model3.json，加上它指到的 .moc3 和貼圖（png）。');
  }

  function makeResolver(entries, root0) {
    var byPath = {}, byLower = {}, byBase = {};
    entries.forEach(function (e) {
      (e.names || [e.path]).forEach(function (n) {
        byPath[n] = e; byLower[n.toLowerCase()] = byLower[n.toLowerCase()] || e;
        var b = base(n).toLowerCase(); (byBase[b] = byBase[b] || []).indexOf(e) < 0 && byBase[b].push(e);
      });
    });
    return function (ref) {
      if (!ref || typeof ref !== 'string') return null;
      var raw = ref, dec = ref; try { dec = decodeURIComponent(ref); } catch (e) { /* 原樣 */ }
      var tries = [norm(root0 + raw), norm(root0 + dec), norm(raw), norm(dec)];
      for (var i = 0; i < tries.length; i++) { if (byPath[tries[i]]) return byPath[tries[i]]; if (byLower[tries[i].toLowerCase()]) return byLower[tries[i].toLowerCase()]; }
      var b = byBase[base(norm(dec)).toLowerCase()];
      return b && b.length === 1 ? b[0] : null;
    };
  }

  function importLive2D(input, opts) {
    opts = opts || {};
    var cb = opts.onProgress, files = input && input.length != null && !(input instanceof Blob) ? Array.prototype.slice.call(input) : [input];
    if (!files.length || !files[0]) return Promise.reject(AvatarError('empty', '沒有選到檔案'));
    var big = files.filter(function (f) { return (f.size || 0) > LIMIT.file; })[0];
    if (big) return Promise.reject(AvatarError('big', '「' + big.name + '」有 ' + mb(big.size) + '，超過單一檔案 ' + mb(LIMIT.file) + ' 的上限。手機載太大的模型會很燙也很慢，建議把貼圖縮成 2048 以下再試。'));
    var isZip = files.length === 1 && (/\.zip$/i.test(files[0].name) || /zip/.test(files[0].type || ''));
    if (files.length === 1 && /\.vrm$/i.test(files[0].name)) return Promise.reject(AvatarError('isvrm', '這是 VRM 檔，請到「我的 VRM」那裡匯入。'));
    persist();
    return (isZip ? unzipFile(files[0], cb) : readFolder(files, cb)).then(function (entries) {
      emit(cb, 'check', 0.2);
      var cands = pickModel3(entries), warn = [];
      if (cands.length > 1) warn.push('裡面有 ' + cands.length + ' 個模型，先用「' + base(cands[0].path) + '」。想用別的，請只壓那一個。');
      var m3 = cands[0], root0 = dir(m3.path), json;
      try { json = JSON.parse(txt(m3.bytes)); } catch (e) { throw AvatarError('badjson', '「' + base(m3.path) + '」不是正確的 JSON（可能壞了或被改過）。'); }
      var FR = json && json.FileReferences;
      if (!FR || typeof FR !== 'object') throw AvatarError('badjson', '「' + base(m3.path) + '」裡沒有 FileReferences，不是 Live2D 的模型說明檔。');
      var find = makeResolver(entries, root0), keep = {}, files2 = [];
      function take(ref, label, required) {
        var e = find(ref);
        if (!e) { if (required) throw AvatarError('missing', label + '「' + ref + '」不在你選的檔案裡。請確認整個模型資料夾都有壓進去。'); warn.push(label + '「' + ref + '」找不到，先略過。'); return null; }
        var p = norm(e.path.slice(0, root0.length) === root0 ? e.path.slice(root0.length) : e.path);
        if (!keep[p]) { keep[p] = 1; files2.push({ p: p, t: mimeOf(p), b: e.bytes.buffer.slice(e.bytes.byteOffset, e.bytes.byteOffset + e.bytes.byteLength) }); }
        return p;
      }
      if (!FR.Moc) throw AvatarError('nomoc', '模型說明檔裡沒有寫 .moc3 在哪裡。');
      var mocE = find(FR.Moc);
      if (!mocE) throw AvatarError('missing', '模型本體「' + FR.Moc + '」不在你選的檔案裡。');
      var h = mocE.bytes;
      if (!(h[0] === 0x4D && h[1] === 0x4F && h[2] === 0x43 && h[3] === 0x33)) throw AvatarError('badmoc', '「' + base(mocE.path) + '」不是正確的 .moc3（檔頭不對，可能是加密過或壞掉的模型）。');
      var mocVer = h[4] || 0;
      if (mocVer > 6) warn.push('這個模型是比較新的 Cubism 版本輸出的，可能有部分效果顯示不出來。');
      var out = JSON.parse(JSON.stringify(json));
      out.FileReferences = {};
      out.FileReferences.Moc = take(FR.Moc, '模型本體', true);
      var tex = Array.isArray(FR.Textures) ? FR.Textures : [];
      if (!tex.length) throw AvatarError('notex', '模型說明檔裡沒有任何貼圖。');
      out.FileReferences.Textures = tex.map(function (t, i) { return take(t, '第 ' + (i + 1) + ' 張貼圖', true); });
      ['Physics', 'Pose', 'DisplayInfo', 'UserData'].forEach(function (k) { if (FR[k]) { var p = take(FR[k], { Physics: '物理設定', Pose: '姿勢設定', DisplayInfo: '顯示設定', UserData: '使用者資料' }[k], false); if (p) out.FileReferences[k] = p; } });
      var exps = [];
      if (Array.isArray(FR.Expressions)) {
        out.FileReferences.Expressions = [];
        FR.Expressions.forEach(function (x) {
          if (!x || !x.File) return;
          var p = take(x.File, '表情', false); if (!p) return;
          var nm = String(x.Name || base(p).replace(/\.exp3\.json$/i, ''));
          out.FileReferences.Expressions.push({ Name: nm, File: p }); exps.push(nm);
        });
      }
      var motions = {};
      if (FR.Motions && typeof FR.Motions === 'object') {
        out.FileReferences.Motions = {};
        Object.keys(FR.Motions).forEach(function (g) {
          var arr = (Array.isArray(FR.Motions[g]) ? FR.Motions[g] : []).map(function (mo) {
            if (!mo || !mo.File) return null;
            var p = take(mo.File, '動作', false); if (!p) return null;
            var c = Object.assign({}, mo, { File: p }); delete c.Sound;   // 動作附帶的音效不帶（通話有自己的聲音）
            return c;
          }).filter(Boolean);
          if (arr.length) { out.FileReferences.Motions[g] = arr; motions[g] = arr.length; }
        });
      }
      // 太多「找不到」的時候不要一條一條列
      if (warn.length > 6) warn = warn.slice(0, 5).concat(['還有 ' + (warn.length - 5) + ' 個檔案找不到，先略過。']);
      var size = files2.reduce(function (s, f) { return s + f.b.byteLength; }, 0);
      if (size > 120 * MB) warn.push('這個模型有 ' + mb(size) + '，比較大：手機、平板第一次載入會慢一點、也比較耗電。貼圖縮到 2048 以下會順很多。');
      var groups = Array.isArray(json.Groups) ? json.Groups : [];
      var lip = groups.filter(function (g) { return g && /lipsync/i.test(g.Name); })[0], blink = groups.filter(function (g) { return g && /eyeblink/i.test(g.Name); })[0];
      var nm = String(opts.name || base(m3.path).replace(/\.model3\.json$/i, '') || '我的 Live2D').slice(0, 40);
      var id = 'l2d_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      var meta = {
        id: id, kind: 'live2d', name: nm, size: size, at: Date.now(), thumb: '',
        info: { expressions: exps, motions: motions, textures: tex.length, lipSync: lip ? (lip.Ids || []).length : 0, eyeBlink: blink ? (blink.Ids || []).length : 0, moc: mocVer },
        warn: warn
      };
      emit(cb, 'save', 0.6);
      return save(meta, { id: id, settings: out, files: files2 }).then(function () { emit(cb, 'done', 1); return meta; });
    });
  }

  // ───────── VRM ─────────
  function glbJSON(buf) {
    var dv = new DataView(buf);
    if (buf.byteLength < 20 || dv.getUint32(0, true) !== 0x46546C67) return null;   // 'glTF'
    var ver = dv.getUint32(4, true), off = 12, json = null, bin = null;
    while (off + 8 <= buf.byteLength) {
      var len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
      if (type === 0x4E4F534A && !json) { try { json = JSON.parse(stripBOM(new TextDecoder('utf-8').decode(new Uint8Array(buf, off + 8, len)))); } catch (e) { json = 'bad'; } }
      else if (type === 0x004E4942 && !bin) bin = { off: off + 8, len: len };
      off += 8 + len;
    }
    return { ver: ver, json: json, bin: bin };
  }
  function imageBytes(buf, g, idx) {
    try {
      var img = g.json.images[idx]; if (!img || img.bufferView == null || !g.bin) return null;
      var bv = g.json.bufferViews[img.bufferView];
      return new Blob([new Uint8Array(buf, g.bin.off + (bv.byteOffset || 0), bv.byteLength)], { type: img.mimeType || 'image/png' });
    } catch (e) { return null; }
  }
  /** 圖片 → 小縮圖（dataURL）；失敗回 '' */
  function thumbFrom(blob, size) {
    size = size || 192;
    if (!blob) return Promise.resolve('');
    return new Promise(function (res) {
      var u = URL.createObjectURL(blob), im = new Image();
      im.onload = function () {
        try {
          var c = document.createElement('canvas'), s = Math.min(1, size / Math.max(im.width, im.height));
          c.width = Math.max(1, Math.round(im.width * s)); c.height = Math.max(1, Math.round(im.height * s));
          c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
          res(c.toDataURL('image/webp', 0.82));
        } catch (e) { res(''); }
        URL.revokeObjectURL(u);
      };
      im.onerror = function () { URL.revokeObjectURL(u); res(''); };
      im.src = u;
    });
  }
  function vrmMeta(g) {
    var ext = (g.json && g.json.extensions) || {}, out = { version: '', title: '', author: '', license: [], expressions: [] };
    if (ext.VRMC_vrm) {
      var v = ext.VRMC_vrm, m = v.meta || {};
      out.version = '1.0'; out.title = m.name || ''; out.author = (m.authors || []).join('、');
      var lic = [];
      if (m.avatarPermission) lic.push({ onlyAuthor: '只有作者本人可以使用', onlySeparatelyLicensedPerson: '要另外取得授權才能使用', everyone: '任何人都可以使用' }[m.avatarPermission] || m.avatarPermission);
      if (m.commercialUsage) lic.push({ personalNonProfit: '只能個人非營利使用', personalProfit: '個人可以營利使用', corporation: '公司也可以商用' }[m.commercialUsage] || m.commercialUsage);
      if (m.allowExcessivelySexualUsage === false) lic.push('不允許性暗示的用途');
      if (m.allowExcessivelyViolentUsage === false) lic.push('不允許暴力的用途');
      if (m.licenseUrl) lic.push('授權條款：' + m.licenseUrl);
      out.license = lic;
      var ex = v.expressions || {};
      out.expressions = Object.keys(ex.preset || {}).concat(Object.keys(ex.custom || {}));
      out.thumbIdx = m.thumbnailImage;
    } else if (ext.VRM) {
      var v0 = ext.VRM, m0 = v0.meta || {};
      out.version = '0.x'; out.title = m0.title || ''; out.author = m0.author || '';
      var l0 = [];
      if (m0.allowedUserName) l0.push({ OnlyAuthor: '只有作者本人可以使用', ExplicitlyLicensedPerson: '要另外取得授權才能使用', Everyone: '任何人都可以使用' }[m0.allowedUserName] || m0.allowedUserName);
      if (m0.commercialUssageName) l0.push(m0.commercialUssageName === 'Allow' ? '可以商用' : '不能商用');
      if (m0.sexualUssageName === 'Disallow') l0.push('不允許性暗示的用途');
      if (m0.violentUssageName === 'Disallow') l0.push('不允許暴力的用途');
      if (m0.licenseName) l0.push('授權：' + m0.licenseName + (m0.otherLicenseUrl ? '（' + m0.otherLicenseUrl + '）' : ''));
      out.license = l0;
      var gs = (v0.blendShapeMaster && v0.blendShapeMaster.blendShapeGroups) || [];
      out.expressions = gs.map(function (x) { return x.presetName && x.presetName !== 'unknown' ? x.presetName : x.name; }).filter(Boolean);
      if (m0.texture != null && g.json.textures && g.json.textures[m0.texture]) out.thumbIdx = g.json.textures[m0.texture].source;
    }
    return out;
  }
  function importVRM(file, opts) {
    opts = opts || {};
    var cb = opts.onProgress;
    if (!file) return Promise.reject(AvatarError('empty', '沒有選到檔案'));
    if (/\.zip$/i.test(file.name)) return Promise.reject(AvatarError('iszip', '這是 zip。Live2D 模型請到「我的 Live2D」匯入；VRM 請直接選 .vrm 檔。'));
    if (/\.(pmx|pmd|fbx|obj|blend)$/i.test(file.name)) return Promise.reject(AvatarError('notvrm', '這是一般的 3D 模型檔，不是 VRM。可以用 VRoid Studio、Blender 的 VRM 外掛或 Unity 的 UniVRM 轉成 .vrm。'));
    if ((file.size || 0) > LIMIT.file) return Promise.reject(AvatarError('big', '這個 VRM 有 ' + mb(file.size) + '，超過 ' + mb(LIMIT.file) + ' 的上限。可以在 VRoid Studio 輸出時把貼圖縮小、減少多邊形。'));
    persist();
    emit(cb, 'read', 0.1);
    return readBuf(file).then(function (buf) {
      emit(cb, 'check', 0.4);
      var g = glbJSON(buf);
      if (!g) throw AvatarError('notvrm', '這不是 VRM 檔（檔頭不對，可能壞了或只下載了一半）。');
      if (g.ver !== 2) throw AvatarError('notvrm', '這個檔案是舊版的 glTF（第 ' + g.ver + ' 版），VRM 需要 glTF 2.0。');
      if (!g.json || g.json === 'bad') throw AvatarError('notvrm', '檔案裡的模型說明壞掉了，讀不出來。');
      var ext = g.json.extensions || {};
      // A wearable model must be self-contained. A cast selection in the
      // theater never grants permission to contact a texture or media host.
      for (const list of [g.json.images || [], g.json.buffers || []]) {
        if (!Array.isArray(list) || list.some(part=>part.uri!=null &&
            (typeof part.uri!=='string' || !/^data:(image\/(png|jpeg|webp|ktx2)|application\/(octet-stream|gltf-buffer));base64,/i.test(part.uri))))
          throw AvatarError('external','模型含外部連結，請匯入已嵌入貼圖和資料的 VRM。');
      }
      if (!ext.VRMC_vrm && !ext.VRM) throw AvatarError('novrm', '這是一般的 glb 3D 模型，沒有 VRM 的人體骨架和表情設定，沒辦法眨眼、說話。請用 VRoid Studio 或 UniVRM 輸出成 VRM。');
      var info = vrmMeta(g), warn = [];
      if (buf.byteLength > 120 * MB) warn.push('這個 VRM 有 ' + mb(buf.byteLength) + '，比較大：手機、平板載入會慢一點、也比較耗電。');
      if (!info.expressions.length) warn.push('這個模型沒有設定表情，說話時嘴巴和表情不會動。');
      else {
        var low = info.expressions.map(function (x) { return String(x).toLowerCase(); });
        if (low.indexOf('aa') < 0 && low.indexOf('a') < 0) warn.push('這個模型沒有「啊」的嘴型，說話時嘴巴可能不會動。');
        if (low.indexOf('blink') < 0) warn.push('這個模型沒有眨眼的表情。');
      }
      if (/onlyAuthor|OnlyAuthor/.test(JSON.stringify(ext))) warn.push('作者設定「只有作者本人可以使用」。如果這不是你自己做的模型，請先確認授權。');
      var nm = String(opts.name || info.title || file.name.replace(/\.vrm$/i, '') || '我的 VRM').slice(0, 40);
      var id = 'vrm_' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
      return thumbFrom(info.thumbIdx != null ? imageBytes(buf, g, info.thumbIdx) : null).then(function (thumb) {
        delete info.thumbIdx;
        var meta = { id: id, kind: 'vrm', name: nm, size: buf.byteLength, at: Date.now(), thumb: thumb, info: info, warn: warn };
        emit(cb, 'save', 0.7);
        return save(meta, { id: id, buf: buf }).then(function () { emit(cb, 'done', 1); return meta; });
      });
    });
  }

  // ───────── 通話背景圖 ─────────
  function setBgImage(charId, file) {
    const access=ticket(charId);
    if (!access)return Promise.reject(AvatarError('lookChanged','角色已變更，請重新選擇。'));
    if (!file || !/^image\//.test(file.type || '')) return Promise.reject(AvatarError('notimg', '請選一張圖片（jpg、png、webp）'));
    if (file.size > 12 * MB) return Promise.reject(AvatarError('big', '背景圖超過 12MB，換一張小一點的。'));
    // 縮成最長邊 1600，省空間也省顯示記憶體
    return new Promise(function (res, rej) {
      var u = URL.createObjectURL(file), im = new Image();
      im.onload = function () {
        var s = Math.min(1, 1600 / Math.max(im.width, im.height)), c = document.createElement('canvas');
        c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
        c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(u);
        c.toBlob(function (b) { if (!b) { rej(AvatarError('notimg', '這張圖讀不出來')); return; } readBuf(b).then(res, rej); }, 'image/jpeg', 0.86);
      };
      im.onerror = function () { URL.revokeObjectURL(u); rej(AvatarError('notimg', '這張圖讀不出來（格式不支援？）')); };
      im.src = u;
    }).then(function (buf) {
      return run('data', 'readwrite', function (s) {
        ok(access.current());
        s.put({id:roleKey('bg',charId,access),buf:buf,type:'image/jpeg'});
      });
    }).then(function () { ok(access.current()); ping(); return true; });
  }
  function roleKey(kind,cid,access) {
    const owner=access.scope;
    return owner?[kind+'.v2',cid,owner.profile,owner.born,owner.revision]:
      kind==='looks'?['looks.v1',cid]:'bg:'+cid;
  }
  function legacyBackground(cid,access) {
    if (!access.scope || access.scope.revision)return false;
    const b=binding(cid);
    return b?.bg==='image' && (b.roleStamp===undefined || b.legacyBackground===true);
  }
  function bgImage(charId) {
    const access=ticket(charId);
    if (!access)return Promise.resolve(null);
    return data(roleKey('bg',charId,access)).then(async d=>{
      if (!access.current())return null;
      if (!d && legacyBackground(charId,access)) d=await data('bg:'+charId);
      return access.current() && d?.buf ? new Blob([d.buf],{type:d.type||'image/jpeg'}) : null;
    });
  }
  async function clearBgImage(charId) {
    const access=ticket(charId);
    ok(access);
    await run('data','readwrite',s=>{
      ok(access.current());
      s.delete(roleKey('bg',charId,access));
      if (legacyBackground(charId,access))s.delete('bg:'+charId);
    });
    ok(access.current());
    ping();
  }

  // Store metadata and payloads under the same role generation. When a
  // legacy shelf is edited, keep references to the original payloads and
  // commit only its small, verified index into the new namespace.
  const lookId=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  function ok(test,code='lookChanged') {
    if (!test) throw AvatarError(code,'Cannot change this look.');
  }
  function shelf(cid,access) {
    const key=roleKey('looks',cid,access),owner=access.scope;
    const old=owner && !owner.revision?['looks.v1',cid]:null;
    function read(store,done) {
      const request=store.get(key);
      request.onsuccess=()=>{
        if (request.result || !old)return done(request.result || {id:key,rev:0,items:[]});
        const prior=store.get(old);
        prior.onsuccess=()=>{
          const slot=prior.result;
          const items=(Array.isArray(slot?.items)?slot.items:[])
            .filter(item=>Number.isSafeInteger(item?.at) && item.at>=owner.born &&
              typeof item.id==='string' && /^[0-9a-f]{32}$/.test(item.id))
            .map(item=>({...item,legacy:true}));
          done({id:key,rev:items.length?slot.rev:0,items});
        };
      };
    }
    function itemKey(item) {
      return [...(item.legacy && old ? old : key),item.id];
    }
    return {key,read,itemKey};
  }
  // A look has a stable id referenced by stage projects. Its optional last
  // version is kept beside the current payload. Neither includes model bytes
  // or the call background. Never permit a key that is not on this shelf.
  const priorKey=(key,id)=>[...key,id,'previous'];
  const validLook=id=>typeof id==='string' && /^[0-9a-f]{32}$/.test(id);
  function cleanName(raw,items,except) {
    const name=String(raw||'').normalize('NFC').trim();
    const normalized=value=>value.normalize('NFKC').toLowerCase();
    ok(name && name.length<=36 && !/[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(name) &&
      !items.some(it=>it.id!==except && normalized(it.name)===normalized(name)),'lookName');
    return name;
  }
  function configuration(b) {
    ok(b && validId(b.model) && ['live2d','vrm'].includes(b.kind),'lookMissing');
    const cfg={};
    for (const k of ['model','kind','framing','x','y','scale','map','baseExp','follow','hide','label','lock',
                      'params','parts','tone','touch']) if (Object.hasOwn(b,k)) cfg[k]=b[k];
    ok(JSON.stringify(cfg).length<=128*1024,'lookFull');
    return cfg;
  }
  function payload(record,kind) {
    ok(record,'lookMissing');
    if (kind!=='portrait') {
      ok(record.cfg?.kind===kind,'lookMissing');
      return {cfg:configuration(record.cfg)};
    }
    const buf=record.portrait;
    ok(buf instanceof ArrayBuffer && buf.byteLength<=3*MB && buf.byteLength>24 &&
       new DataView(buf).getUint32(0)===0x89504e47,'lookImage');
    return {portrait:buf};
  }
  // Protect the last good version if the decoded portrait did not change.
  function samePortrait(a,b) {
    if (a.byteLength!==b.byteLength)return false;
    const x=new Uint8Array(a),y=new Uint8Array(b);
    for(let i=0;i<x.length;i++)if (x[i]!==y[i])return false;
    return true;
  }
  async function shelfData(cid,access,id,options={}) {
    const index=shelf(cid,access);
    let slot,entry,item;
    await run('data','readonly',store=>{
      index.read(store,row=>{
        slot=row;
        if (!id || options.rev!==undefined && options.rev!==row.rev)return;
        item=row.items?.find(x=>x.id===id);
        if (item && (!options.previous || item.previousAt)) {
          const get=store.get(options.previous?priorKey(index.key,id):index.itemKey(item));
          get.onsuccess=()=>{entry=get.result;};
        }
      });
    });
    ok(access.current() && slot && (options.rev===undefined || slot.rev===options.rev));
    return id ? {entry,item} : slot;
  }
  async function looks(cid) {
    const access=ticket(cid);
    ok(access);
    const slot=await shelfData(cid,access);
    return {rev:slot.rev,items:slot.items};
  }
  function sameModel(meta,candidate,kind) {
    return meta && candidate && meta.id===candidate.id && meta.kind===kind &&
      meta.at===candidate.at && meta.name===candidate.name;
  }
  async function look(cid,id,options={}) {
    const access=ticket(cid);
    ok(access && validLook(id));
    const {entry,item}=await shelfData(cid,access,id,options);
    ok(entry && item,'lookMissing');
    const {portrait,cfg}=payload(entry,item.kind);
    if (portrait) return {portrait:new Blob([portrait],{type:'image/png'})};
    let meta=await get(cfg.model);
    ok(access.current());
    if (options.relink) {
      ok(!meta && validId(options.relink.id));
      meta=await get(options.relink.id);
      ok(access.current() && sameModel(meta,options.relink,cfg.kind));
      cfg.model=meta.id;
    }
    ok(meta && meta.kind===cfg.kind,'lookMissing');
    if (access.scope)cfg.roleStamp=access.scope;
    return {cfg};
  }
  // A model edit previews exactly what will be written, not a live view
  // of subsequent changes made in another window.
  async function proposedLook(cid,kind,expected) {
    const access=ticket(cid),b=binding(cid);
    ok(access && b?.kind===kind && JSON.stringify(b)===expected);
    const cfg=configuration(b),meta=await get(cfg.model);
    ok(meta?.kind===kind,'lookMissing');
    ok(access.current() && JSON.stringify(binding(cid))===expected);
    if (access.scope)cfg.roleStamp=access.scope;
    return {cfg};
  }
  async function changeLook(cid,rev,op,params,active=()=>true) {
    const access=ticket(cid);
    ok(access && active());
    const index=shelf(cid,access),key=index.key,d=await db();
    ok(active()&&access.current());
    return new Promise((resolve,reject)=>{
      const tx=d.transaction(['meta','data'],'readwrite'), store=tx.objectStore('data');
      let result,problem;
      const guard=fn=>(...args)=>{
        try { ok(active()&&access.current()); fn(...args); }
        catch (err) { problem=err; tx.abort(); }
      };
      tx.onabort=()=>reject(problem||quota(tx.error));
      tx.oncomplete=()=>{
        if (!active() || !access.current())return reject(AvatarError('lookChanged','角色已變更，請重新選擇。'));
        ping(); resolve({rev:result.rev,items:result.items});
      };
      const fetch=(store,key,then)=>{
        const read=store.get(key);
        read.onsuccess=guard(()=>then(read.result));
      };
      const models=tx.objectStore('meta');
      const validate=(next,save)=>{
        if (!next.cfg)return save();
        fetch(models,next.cfg.model,meta=>{
          ok(meta?.kind===next.cfg.kind,'lookMissing');
          save();
        });
      };
      const capture=(kind,save)=>{
        const b=binding(cid);
        ok(b && b.kind===kind && JSON.stringify(b)===params.expected);
        const value={cfg:configuration(b)};
        validate(value,()=>{
          ok(JSON.stringify(binding(cid))===params.expected);
          save(value);
        });
      };
      index.read(store,guard(row=>{
        ok(Number.isSafeInteger(row.rev) && row.rev===rev && row.rev<Number.MAX_SAFE_INTEGER);
        const items=row.items;
        const commit=()=>{ row.rev++; store.put(row); result=row; };
        if (op==='portrait' || op==='capture') {
          ok(items.length<24,'lookFull');
          const name=cleanName(params.name,items),id=lookId();
          const save=value=>{
            store.add({id:[...key,id],...value});
            items.unshift({name,id,kind:value.cfg?.kind||'portrait',at:Date.now()});
            commit();
          };
          if (op==='portrait')save(payload(params,'portrait'));
          else capture(binding(cid)?.kind,save);
          return;
        }
        ok(validLook(params.id));
        const ix=items.findIndex(it=>it.id===params.id);
        ok(ix>=0);
        const item=items[ix],currentKey=index.itemKey(item);
        const previous=priorKey(key,item.id);
        if (op==='remove') {
          items.splice(ix,1);
          store.delete(currentKey);
          store.delete(previous);
          commit();
          return;
        }
        if (op==='rename') {
          const name=cleanName(params.name,items,item.id);
          ok(name!==item.name,'lookUnchanged');
          item.name=name;
          commit();
          return;
        }
        if (op==='forget') {
          ok(item.previousAt);
          store.delete(previous);
          delete item.previousAt;
          commit();
          return;
        }
        const write=next=>{
          if (item.legacy) {
            // The original id survives migration. Older payloads need not
            // be duplicated once the model and previous version are saved.
            store.delete(currentKey);
            delete item.legacy;
          }
          store.put({id:[...key,item.id],...next});
          commit();
        };
        if (op==='relink') {
          const target=params.model;
          ok(validId(target?.id) && item.kind!=='portrait' && (!params.previous || item.previousAt));
          fetch(store,params.previous?previous:currentKey,stored=>{
            const next=payload(stored,item.kind);
            fetch(models,next.cfg.model,old=>{
              ok(!old);
              fetch(models,target.id,meta=>{
                ok(sameModel(meta,target,item.kind));
                next.cfg.model=meta.id;
                if (params.previous) {
                  store.put({id:previous,...next});
                  commit();
                } else write(next);
              });
            });
          });
          return;
        }
        ok(op==='update' || op==='restore');
        fetch(store,currentKey,stored=>{
          const before=payload(stored,item.kind);
          // Keep one reversible version per look, not a growing copy of
          // each portrait. Swapping and updating the index are one commit.
          const swap=next=>{
            const at=item.changedAt||item.at;
            store.put({id:previous,...before});
            item.changedAt=op==='restore'?item.previousAt:Date.now();
            item.previousAt=at;
            write(next);
          };
          if (op==='restore') {
            ok(item.previousAt);
            fetch(store,previous,old=>{
              const value=payload(old,item.kind);
              validate(value,()=>swap(value));
            });
          } else if (item.kind==='portrait') {
            const next=payload(params,'portrait');
            ok(!samePortrait(before.portrait,next.portrait),'lookUnchanged');
            swap(next);
          } else capture(item.kind,next=>{
            ok(JSON.stringify(next.cfg)!==JSON.stringify(before.cfg),'lookUnchanged');
            swap(next);
          });
        });
      }));
    });
  }
  async function wearLook(cid,id,expected,active=()=>true,rev) {
    const access=ticket(cid);
    ok(access && active());
    const {cfg}=await look(cid,id,{rev});
    if (rev!==undefined)ok((await looks(cid)).rev===rev);
    const prior=binding(cid);
    ok(active() && access.current() && cfg && JSON.stringify(prior)===expected);
    const all=rawBindings(),bg=prior?.bg||'none';
    all[cid]={...cfg,bg,at:Date.now(),roleStamp:access.scope,legacyBackground:legacyBackground(cid,access)};
    writeBind(all);
    ok(access.current() && JSON.stringify(rawBindings()[cid])===JSON.stringify(all[cid]),'lookStorage');
    return binding(cid);
  }

  root.YWAvatars = {
    ticket, looks, look, proposedLook, changeLook, wearLook, removalPlan,
    LIMIT: LIMIT, EMO_KEYS: EMO_KEYS, AvatarError: AvatarError, mb: mb,
    list: list, get: get, data: data, remove: remove, rename: function (id, name) { return patchMeta(id, { name: String(name || '').slice(0, 40) }); },
    setThumb: function (id, thumb) { return patchMeta(id, { thumb: thumb }); },
    usage: usage, importLive2D: importLive2D, importVRM: importVRM,
    bindings: bindings, binding: binding, bind: bind, update: update, unbind: unbind, boundTo: boundTo, guessMap: guessMap,
    setBgImage: setBgImage, bgImage: bgImage, clearBgImage: clearBgImage,
    thumbFrom: thumbFrom
  };
})(window);
