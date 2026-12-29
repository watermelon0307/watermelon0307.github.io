/* 心象美術館 — 私人典藏 COLLECTION（PART 10）與藝術攝影 CAPTURE STUDIO（PART 09），資料結構照 PART 14.4
 *   資料分離：EmotionSnapshot（snaps：快照本身）／GalleryPreset（presets：美化設定）／Artwork（coll：作品，只存 snapshotId 與 presetId）。
 *     收藏時三者各存一份；重新展出時依 snapshotId 取回快照、依 presetId 取回美化設定，也可以換一座展館重新渲染。舊版收藏（只有 v、img）照樣能開。
 *   IndexedDB warmth-gallery v2：coll／snaps／presets／daily（每日縮圖）／series（自訂展覽）。
 *   典藏圖錄：編號、作品名、材質、日期、收藏、搜尋、標籤、資料夾、展覽系列、私密鎖定（本機 PIN）、自訂封面、批量匯出、展館／角色分類、排序。
 *   攝影模式：焦距、曝光、作品上下位置、景深（邊緣虛化，後製近似）、構圖參考線、是否顯示角色名／數值；匯出 8 種規格。
 * 掛法：IGX.over.favorite／coll／capture；IGX.archive 給時間軸、設定、桌面小工具使用。只改呈現，不改角色數值。
 */
(function () {
  'use strict';
  var IGX = window.IGX, WS = window.WarmthState;
  if (!IGX || !WS) return;
  var S = IGX.S, esc = IGX.esc, fmt = IGX.fmt, toast = IGX.toast, DEFS = IGX.DEFS, HBY = IGX.HBY, H = IGX.hook, pad = IGX.pad;
  var root = document.getElementById('igroot'), wrap = document.getElementById('igsheet');

  // ---------- IndexedDB ----------
  var DBP = null, COLL_MAX = 60;
  // Keep the v2 schema. A saved work spans three stores. Every mutation
  // resolves on transaction completion, never on an individual request.
  var activeWrites=new Set(), retired=false;
  window.WOS?.onOwnerChange?.(function(){
    retired=true;
    activeWrites.forEach(function(stop){stop(Error('changed'));});
    if (DBP) DBP.then(function(d){d.close();},function(){});
  });
  function db() {
    if (!currentProfile()) return Promise.reject(Error('changed'));
    if (DBP) return DBP;
    var pending = new Promise(function (res, rej) {
      var blocked=false, q=indexedDB.open('warmth-gallery', 2);
      q.onupgradeneeded=function(){
        if (blocked || !currentProfile()) { q.transaction.abort(); return; }
        var d = q.result;
        if (!d.objectStoreNames.contains('coll')) d.createObjectStore('coll', { keyPath: 'id' });
        if (!d.objectStoreNames.contains('snaps')) d.createObjectStore('snaps', { keyPath: 'snapshotId' });
        if (!d.objectStoreNames.contains('presets')) d.createObjectStore('presets', { keyPath: 'presetId' });
        if (!d.objectStoreNames.contains('daily')) d.createObjectStore('daily', { keyPath: 'k' });
        if (!d.objectStoreNames.contains('series')) d.createObjectStore('series', { keyPath: 'id' });
      };
      q.onerror=function(){rej(q.error);};
      q.onblocked=function(){blocked=true;rej(Error('blocked'));};
      q.onsuccess=function(){
        var d=q.result;
        if (blocked || !currentProfile()) { d.close(); rej(Error('changed')); return; }
        function reset(){if (DBP===pending) DBP=null;}
        d.onversionchange=function(){reset();d.close();};
        d.onclose=reset;
        res(d);
      };
    });
    DBP=pending;
    pending.catch(function(){if (DBP===pending) DBP=null;});
    return pending;
  }

  function transact(stores, mode, start, valid) {
    function live(){return currentProfile() && (!valid || valid());}
    return db().then(function (d) {
      if (!live()) throw Error('changed');
      return new Promise(function (resolve,reject) {
        var t=d.transaction(stores,mode), reason=null, result;
        function stop(err){
          if (reason) return;
          reason=err;
          try { t.abort(); } catch (_) {}
        }
        // IDB requests must be issued inside the active event callback.
        // Abort the whole transaction even if a *synchronous* later call fails.
        function read(req,consume){
          req.onsuccess=function(){
            if (reason) return;
            try {
              if (!live()) throw Error('changed');
              consume(req.result);
            } catch (e) { stop(e); }
          };
        }
        if (mode==='readwrite') activeWrites.add(stop);
        t.onabort=function(){
          activeWrites.delete(stop);
          reject(reason || t.error || Error('abort'));
        };
        t.oncomplete=function(){
          activeWrites.delete(stop);
          try { resolve(typeof result==='function' ? result() : result); }
          catch (e) { reject(e); }
        };
        try { result=start(t,read); } catch (e) { stop(e); }
      });
    });
  }
  function tx(store, mode, fn) {
    return transact(store,mode,function(t){
      var req=fn(t.objectStore(store));
      if (req) return function(){return req.result;};
    });
  }
  function getAll(store) {
    return tx(store,'readonly',function(st){return st.getAll();}).catch(function(){
      if (currentProfile()) toast('暫時無法讀取典藏，請稍後再試');
      return [];
    });
  }
  function getOne(store, key) {
    return tx(store,'readonly',function(st){return st.get(key);}).then(function(row){return row || null;},
      function(){return null;});
  }
  function put(store, v) { return tx(store, 'readwrite', function (st) { st.put(v); }); }
  function del(store, k) { return tx(store, 'readwrite', function (st) { st.delete(k); }); }

  // ---------- 編號、PIN ----------
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } }
  function peekNo() { var n=Number(lsGet('warmth.gallery.no',0)); return (Number.isSafeInteger(n) && n>0 ? n : 0)+1; }

  function noStr(n) { return 'No.' + String(n).padStart(3, '0'); }
  function pinHash(p) { var h = 5381; p = 'ig:' + p; for (var i = 0; i < p.length; i++) h = ((h << 5) + h + p.charCodeAt(i)) | 0; return String(h >>> 0); }
  var unlockedAt = 0;
  var isUnlocked = function () { return unlockedAt > 0 && Date.now() >= unlockedAt && Date.now() - unlockedAt < 5 * 60e3; };

  // ---------- 美化設定 GalleryPreset ----------
  function makePreset() {
    var at = window.IGAtelier ? window.IGAtelier.get() : {}, au = window.IGAudio ? window.IGAudio.get() : {}, hp = (IGX.HP || {})[S.hall] || {};
    return {
      presetId: null, galleryType: S.hall, schemaVersion: 2,
      materialSettings: { mat: at.mat || {}, tune: at.tune || {}, tex: at.tex || {} }, lightingSettings: at.light || {},
      geometrySettings: JSON.parse(JSON.stringify(hp)), environmentSettings: { bg: at.bg, studio: at.studio, ped: at.ped, ptc: at.ptc, amt: at.amt },
      animationSettings: at.anim || {}, typographySettings: at.lay || {},
      soundSettings: { master: au.master, ambient: au.ambient, sfx: au.sfx, muted: !!au.muted }, accessibilitySettings: JSON.parse(JSON.stringify((IGX.A11Y) || {}))
    };
  }
  function presetKey(p) { var c = Object.assign({}, p); delete c.presetId; return 'p' + IGX.hashStr(JSON.stringify(c)); }
  IGX.hashStr = function (s) { var h = 2166136261; for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36); };
  function applyPreset(p) {
    if (!p) return;
    try {
      if (window.IGAtelier) window.IGAtelier.apply({ v: 1, mat: (p.materialSettings || {}).mat, tune: (p.materialSettings || {}).tune, tex: (p.materialSettings || {}).tex, light: p.lightingSettings, bg: (p.environmentSettings || {}).bg, studio: (p.environmentSettings || {}).studio, ped: (p.environmentSettings || {}).ped, ptc: (p.environmentSettings || {}).ptc, amt: (p.environmentSettings || {}).amt, lay: p.typographySettings, anim: p.animationSettings });
      if (p.geometrySettings && p.galleryType) { IGX.HP[p.galleryType] = p.geometrySettings; try { localStorage.setItem('warmth.gallery.halls', JSON.stringify(IGX.HP)); } catch (e) { /* 略過 */ } }
    } catch (e) { /* 略過 */ }
  }

  // ---------- 作品 Artwork ----------
  function norm(x) {   // 舊版收藏（id／cid／name／hall／day／at／v／img）也轉成新格式讀取
    if (!x) return x;
    if (!x.artworkId) {
      x.artworkId = x.id; x.createdAt = x.createdAt || parseInt(String(x.id).slice(1), 10) || x.at; x.thumbnail = x.thumbnail || x.img; x.artworkName = x.artworkName || (x.name || '') + ' · ' + (HBY[x.hall] ? HBY[x.hall].zh : '');
      x.charName = x.charName || x.name; x.tags = x.tags || []; x.legacy = true;
    }
    x.tags = x.tags || []; x.no = x.no || 0;
    return x;
  }
  // The original light client fell back to localStorage on mobile.
  // Move that small queue only when a collection is actually requested.
  // Never replace a current work, even when an old timestamp ID collides.
  var legacyImport=null, legacyKey='warmth.gallery.coll';
  function recoverLegacy(){
    if (!currentProfile()) return Promise.reject(Error('changed'));
    if (legacyImport) return legacyImport;
    var raw,rows;
    try {
      raw=localStorage.getItem(legacyKey);
      if (!raw) return Promise.resolve();
      rows=JSON.parse(raw);
      if (!Array.isArray(rows) || !rows.every(function(x){
        return x && typeof x.id==='string' && x.id && !x.artworkId &&
          typeof x.cid==='string' && Array.isArray(x.v);
      })) throw Error('legacy');
    } catch (e) {
      if (raw) return Promise.reject(Error('legacy'));
      return Promise.resolve();
    }
    if (!rows.length) return Promise.resolve();
    function unchanged(){return currentProfile() && localStorage.getItem(legacyKey)===raw;}
    legacyImport=transact('coll','readwrite',function(t,read){
      var store=t.objectStore('coll');
      function restore(i,alternate){
        if (i>=rows.length) return;
        var old=rows[i];
        var record=alternate ? Object.assign({},old,{id:'legacy-'+i+'-'+old.id}) : old;
        read(store.get(record.id),function(found){
          if (!found) store.add(record);
          else if (JSON.stringify(found)!==JSON.stringify(record)) {
            if (alternate) throw Error('conflict');
            restore(i,true);
            return;
          }
          restore(i+1,false);
        });
      }
      restore(0,false);
    },unchanged).then(function(){
      if (!unchanged()) throw Error('changed');
      localStorage.removeItem(legacyKey);
    }).finally(function(){legacyImport=null;});
    return legacyImport;
  }
  function list() {
    return recoverLegacy().catch(function(){
      if (currentProfile()) toast('舊收藏尚未移入，原件已保留，請稍後再試');
    }).then(function(){return getAll('coll');}).then(function(rows){return rows.map(norm);});
  }
  // Reading the count must not clone covers or thumbnail data.
  function count() {
    return recoverLegacy().then(function(){return tx('coll','readonly',function(st){return st.count();});});
  }
  // Compare only metadata kept for the current confirmation. Covers are
  // never written to localStorage, diagnostic logs or DOM attributes here.
  function identity(row) {
    return JSON.stringify([row.id,row.cid,row.snapshotId,row.presetId,
      !!row.locked,row.revision||0,row.at,row.artworkName,row.folder,row.series,row.tags]);
  }
  function readCollection(t,read,finish) {
    var result={works:[],keys:{},locked:0};
    var pending=4;
    function done(){ if (--pending===0) finish(result); }
    read(t.objectStore('coll').openCursor(),function(cur){
      if (!cur) { done(); return; }
      var row=norm(cur.value);
      result.works.push(identity(row));
      if (row.locked) result.locked++;
      cur.continue();
    });
    ['snaps','presets','series'].forEach(function(name){
      read(t.objectStore(name).getAllKeys(),function(keys){result.keys[name]=keys;done();});
    });
  }
  function clearScope(plan,valid) {
    var stores=workStores.concat(['series']);
    return transact(stores,plan?'readwrite':'readonly',function(t,read){
      var current;
      readCollection(t,read,function(meta){
        current=meta;
        if (!plan) return;
        if (!valid || !valid() || JSON.stringify(meta)!==JSON.stringify(plan)) throw Error('changed');
        stores.forEach(function(name){t.objectStore(name).clear();});
      });
      return function(){return current;};
    },valid);
  }
  function prepareClear(){return recoverLegacy().then(function(){return clearScope(null);});}
  function clear(plan,valid) {
    if (!plan || typeof valid!=='function') return Promise.reject(Error('confirm'));
    return clearScope(plan,valid).then(function(){
      all=[];cur=null;Q.sel=null;unlockedAt=0;
    });
  }

  // A snapshot or a preset may belong to several works. Remove just the
  // selected rows and their *last* references in one write transaction.
  function removeWorks(items, valid){
    var chosen=new Map(items.map(function(x){return [x.id,identity(x)];}));
    if (!chosen.size || chosen.size!==items.length) return Promise.reject(Error('selection'));
    return transact(workStores,'readwrite',function(t,read){
      var removing=[], snaps=new Set(), presets=new Set();
      var coll=t.objectStore('coll');
      read(coll.openCursor(),function(row){
        if (row) {
          var item=norm(row.value);
          if (chosen.has(item.id)) {
            if (!accessible(item) || chosen.get(item.id)!==identity(item)) throw Error('changed');
            removing.push(item);
          } else {
            if (item.snapshotId) snaps.add(item.snapshotId);
            if (item.presetId) presets.add(item.presetId);
          }
          row.continue();
          return;
        }
        if (chosen.size!==removing.length || !removing.every(accessible)) throw Error('changed');
        removing.forEach(function(x){
          coll.delete(x.id);
          if (x.snapshotId && !snaps.has(x.snapshotId)){
            snaps.add(x.snapshotId);
            t.objectStore('snaps').delete(x.snapshotId);
          }
          if (x.presetId && !presets.has(x.presetId)){
            presets.add(x.presetId);
            t.objectStore('presets').delete(x.presetId);
          }
        });
      });
    },valid);
  }
  var deleteChoice=null;
  function chooseDelete(bulk){
    var selected=bulk?selItems():[byId(cur)], box=document.getElementById(bulk?'iga-bx':'iga-cf');
    deleteChoice=null;
    if (!selected.length) { toast('先選幾件'); return; }
    if (!box || !selected.every(accessible)) return;
    var action=bulk?'ar-bdel-ok':'ar-del-ok';
    box.innerHTML='<div class="igs-confirm" role="alertdialog"><p>刪除選取的 '+selected.length+
      ' 件作品和不再使用的快照與美化設定？刪除後無法復原。</p><div><button class="ig-btn" data-g="'+
      (bulk?'ar-bx-cancel':'ar-dcancel')+'">取消</button><button class="ig-btn pri" data-g="'+action+'">刪除</button></div></div>';
    deleteChoice={button:box.querySelector('.pri'),items:selected,bulk:bulk,selection:Q.sel};
  }
  function confirmDelete(button){
    var choice=deleteChoice;
    if (!choice || !button || button!==choice.button || button.disabled || !button.isConnected) return;
    deleteChoice=null;
    button.disabled=true;
    var items=choice.items;
    function valid(){
      return button.isConnected && (choice.bulk ?
        Q.sel===choice.selection && Q.sel.length===items.length && items.every(function(x,i){return Q.sel[i]===x.id;}) :
        cur===items[0].id);
    }
    return removeWorks(items,valid).then(function(){
      if (!currentProfile()) return;
      toast('已刪除 '+items.length+' 件');
      if (!valid()) return;
      Q.sel=null;openColl();
    },function(){
      if (!currentProfile()) return;
      toast('未刪除作品，請重新確認後再試');
      if (button.isConnected) openColl();
    });
  }
  function thumb(w, h) {
    var art = IGX.artCap(w, h);
    if (!art || !art.getContext) return null;
    var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d'); IGX.paintBg(x, w, h); x.drawImage(art, 0, 0, w, h);
    try { return c.toDataURL('image/jpeg', 0.8); } catch (e) { return null; }
  }
  var workStores=['coll','snaps','presets'];
  function insertWork(art,snapshot,preset) {
    return transact(workStores,'readwrite',function(t,read){
      var coll=t.objectStore('coll');
      // Avoid cloning a collection of covers just to check the limit.
      read(coll.count(),function(total){
        if (total<COLL_MAX) { store(); return; }
        var unlocked=0;
        read(coll.openCursor(),function(cur){
          if (!cur) { store(); return; }
          if (!cur.value.locked && ++unlocked>=COLL_MAX) throw Error('full');
          cur.continue();
        });
      });
      function store(){
        // Never overwrite another work or a still-referenced snapshot.
        // Re-rendering a previous day can reuse an ID with different values.
        function link(name,key,row,next){
          var assets=t.objectStore(name);
          read(assets.get(row[key]),function(previous){
            if (previous && JSON.stringify(previous)!==JSON.stringify(row)){
              row[key]+='|'+art.id;
              art[key]=row[key];
            }
            if (!previous || previous[key]!==row[key]) assets.add(row);
            next();
          });
        }
        link('snaps','snapshotId',snapshot,function(){
          link('presets','presetId',preset,function(){
            art.no=peekNo();
            coll.add(art);
          });
        });
      }
    });
  }
  var favBusy = false;
  function favorite() {
    if (!window.IG3D || !S.snap || favBusy || !currentProfile()) return;
    favBusy=true;
    var art;
    try {
      var img = null; try { img = thumb(320, 400); } catch (e) { img = null; }
      var snapId = S.snap.snapshotId || (S.cid + '|' + S.snap.at) + '|' + IGX.hashStr(S.snap.values.join(',')), pre = JSON.parse(JSON.stringify(makePreset()));
      pre.presetId = presetKey(pre);
      var snapRec = { snapshotId: snapId, characterId: S.cid, schemaVersion: 2, timestamp: S.snap.at, values: S.snap.values.slice(), eventReferences: S.snap.eventReferences || [], sourceType: S.snap.sourceType || 'derived', generationSeed: S.snap.generationSeed || null };
      var now = Date.now();
      art = { id: 'c' + now, artworkId: 'c' + now, snapshotId: snapId, presetId: pre.presetId, artworkName: (S.hideName ? '無題' : S.ch.name) + ' · ' + HBY[S.hall].zh, createdAt: now, thumbnail: img, img: img, exportSettings: { fmt: 'card' }, privacySettings: { hideName: !!S.hideName, hideValues: false },
        no: 0, cid: S.cid, charName: S.ch.name, hall: S.hall, day: S.day, at: S.snap.at, v: S.snap.values.slice(), finish: finishName(), tags: [], folder: '', series: '', fav: true, locked: false };
    } catch (_) {
      favBusy=false;
      toast('目前無法建立快照，請稍後重試');
      return;
    }
    return recoverLegacy().then(function(){return insertWork(art,snapRec,pre);}).then(function(){
      if (!currentProfile()) return;
      lsSet('warmth.gallery.no',Math.max(art.no,peekNo()-1));
      toast('收進典藏了，'+noStr(art.no)+' '+HBY[art.hall].zh);
    },function(e) {
      if (!currentProfile()) return;
      if (e.message==='full') toast('已達 '+COLL_MAX+' 件上限，舊作已保留。請先在圖錄整理空間');
      else if (e.name==='QuotaExceededError') toast('裝置空間不足，這件作品沒有存入');
      else toast('收藏未存入，請稍後重試');
    }).finally(function(){favBusy=false;});
  }
  function finishName() {
    try { var i = window.IG3D.info() || {}; if (i.finish) return ({ clear: '透明水晶', frost: '磨砂冰晶', smoke: '煙霧玻璃', iris: '虹彩玻璃', champagne: '香檳玻璃', sapphire: '藍寶石玻璃', amber: '琥珀玻璃', black: '黑玻璃' })[i.finish] || i.finish; if (i.mat) return i.mat; } catch (e) { /* 略過 */ }
    return ({ midnight: '光學玻璃', galaxy: '液態金屬', conservatory: '彩繪玻璃', sculpture: window.IG3D && window.IG3D.stoneName ? (window.IG3D.stoneName() || '黑曜石') : '黑曜石' })[S.hall] || '';
  }
  // 重新展出：依 snapshotId 取回快照、依 presetId 取回美化設定；hall 可以換成別的展館重新渲染
  function reopen(a, hall) {
    if (!currentProfile() || !accessible(a)) { toast('請先在圖錄解鎖作品'); return Promise.resolve(false); }
    var active=S.cid;
    return Promise.all([a.snapshotId ? getOne('snaps', a.snapshotId) : null, a.presetId ? getOne('presets', a.presetId) : null]).then(function (r) {
      if (!currentProfile() || active!==S.cid || !accessible(a)) return false;
      var sn = r[0], pre = r[1], values = (sn && sn.values) || a.v;
      if (sn && sn.characterId && a.cid && a.cid!==sn.characterId) { toast('快照和作品的角色不相符'); return false; }
      if (!values) { toast('這件作品的快照遺失了'); return; }
      var go = function () {
        if (!currentProfile() || !accessible(a)) return false;
        var cross = hall && hall !== a.hall;
        if (pre && !cross) applyPreset(pre);
        S.view = { at: a.at, label: cross ? '換展館重新渲染' : '收藏的快照' }; if (hall) S.hall = hall; else if (HBY[a.hall]) S.hall = a.hall;
        S.mode = 'whole'; S.tools = { auto: true }; S.subt = {};
        IGX.show(Object.assign({}, S.snap, { values: values.slice(), at: a.at, dir: values.map(function () { return 'flat'; }), generationSeed: (sn && sn.generationSeed) || S.snap.generationSeed }), true);
        toast((cross ? '用「' + HBY[S.hall].zh + '」重新渲染 ' : '重新展出 ') + noStr(a.no || 0) + (pre && !cross ? '，含當時的美化設定' : ''));
        return true;
      };
      if (a.cid && a.cid !== S.cid) {
        var c = S.chars.filter(function (x) { return x.id === a.cid; })[0];
        if (!c) { toast('找不到這件作品的角色'); return; }
        return IGX.setChar(c).then(function (ready) { if (ready && S.cid === a.cid) return go(); });
      }
      return go();
    });
  }

  // ---------- 展覽系列 ----------
  var SERIES_DEFAULT = ['無聲的午夜', '銀河中的冬日', '玻璃花房的午後', '黑色形體研究'];
  function seriesList() { return getAll('series').then(function (a) { return a.sort(function (x, y) { return x.at - y.at; }); }); }

  // ---------- 典藏圖錄 UI ----------
  var Q = { q: '', hall: '', cid: '', folder: '', series: '', sort: 'new', sel: null };
  var all = [];
  function currentProfile() {
    return !retired && window.YWIdn?.isCurrent?.()!==false && window.WOS?.isCurrentProfile?.()!==false;
  }
  function accessible(x) { return !!x && (!x.locked || isUnlocked()); }
  function redact(x,txt) {
    var value=String(txt||'');
    [x.charName,x.name,x.cid].forEach(function(key){if(key)value=value.split(key).join('角色');});
    return value;
  }
  function labelFor(x,txt) {
    if (!S.hideName) return txt;
    var value=redact(x || {},txt);
    if (S.ch) value=redact({charName:S.ch.name,cid:S.cid},value);
    return value;
  }
  function titleOf(x) { return labelFor(x,x.artworkName); }
  function ownerName(x) { return S.hideName ? '—' : (x.charName || x.name || ''); }
  function matches(x) {
    if (!accessible(x)) return !Q.q && !Q.hall && !Q.cid && !Q.folder && !Q.series;
    if (Q.hall && x.hall !== Q.hall) return false; if (Q.cid && x.cid !== Q.cid) return false;
    if (Q.folder && x.folder !== Q.folder) return false; if (Q.series && x.series !== Q.series) return false;
    if (Q.q) { var t = (titleOf(x) + ' ' + labelFor(x,(x.tags || []).join(' ')) + ' ' + (x.finish || '') + ' ' + noStr(x.no) + ' ' + (S.hideName ? '' : x.charName) + ' ' + (HBY[x.hall] ? HBY[x.hall].zh : '')).toLowerCase(); if (t.indexOf(Q.q.toLowerCase()) < 0) return false; }
    return true;
  }
  function sorted(a) {
    var f = { new: function (x, y) { return y.createdAt - x.createdAt; }, old: function (x, y) { return x.createdAt - y.createdAt; }, no: function (x, y) { return x.no - y.no; }, hall: function (x, y) { return (x.hall > y.hall ? 1 : -1) || (y.createdAt - x.createdAt); }, who: function (x, y) { return ((x.charName || '') > (y.charName || '') ? 1 : -1) || (y.createdAt - x.createdAt); } }[Q.sort];
    return a.slice().sort(f);
  }
  function sel(id, label, cur, opts) { return '<label class="iga-sel"><span>' + label + '</span><select data-f="' + id + '" aria-label="' + label + '">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (cur === o[0] ? ' selected' : '') + '>' + esc(o[1]) + '</option>'; }).join('') + '</select></label>'; }
  var archView=0;
  function openColl(keep,caret) {
    var version=++archView;
    clearTimeout(qT);cur=null;deleteChoice=null;askPin.cb=null;
    list().then(function (a) {
      if (version!==archView || !currentProfile()) return;
      all = a;
      var chars=Object.create(null),folders=Object.create(null),series=Object.create(null);
      if (S.hideName) Q.cid='';
      if (Q.sel) Q.sel=Q.sel.filter(function(id){return accessible(byId(id));});
      a.filter(accessible).forEach(function (x) { if (x.cid) chars[x.cid] = x.charName; if (x.folder) folders[x.folder] = labelFor(x,x.folder); if (x.series) series[x.series] = labelFor(x,x.series); });
      var show = sorted(a.filter(matches));
      var h = '<div class="ig-k">藝術圖錄</div><div class="ig-h">私人典藏</div><p class="ig-note" style="margin-top:6px">點一件作品，會依存下的快照與美化設定重新展出；也可以換一座展館重新渲染。共 ' + a.length + ' 件（最多 ' + COLL_MAX + ' 件，鎖定的不計）。</p>' +
        '<div class="iga-bar"><input type="search" data-f="q" value="' + esc(Q.q) + '" placeholder="搜尋名稱、標籤、材質、編號" aria-label="搜尋典藏"></div>' +
        '<div class="iga-filters">' + sel('hall', '展館', Q.hall, [['', '全部展館']].concat(IGX.HALLS.map(function (x) { return [x.k, x.zh]; }))) +
        (S.hideName ? '' : sel('cid', '角色', Q.cid, [['', '全部角色']].concat(Object.keys(chars).map(function (k) { return [k, chars[k]]; })))) +
        sel('folder', '資料夾', Q.folder, [['', '全部資料夾']].concat(Object.keys(folders).map(function (k) { return [k, folders[k]]; }))) +
        sel('series', '展覽', Q.series, [['', '全部展覽']].concat(Object.keys(series).map(function (k) { return [k, series[k]]; }))) +
        sel('sort', '排序', Q.sort, [['new', '日期：新到舊'], ['old', '日期：舊到新'], ['no', '編號'], ['hall', '展館'], ['who', '角色']]) + '</div>' +
        '<div class="iga-tb"><button class="ig-btn" data-g="ar-multi">' + (Q.sel ? '取消選取' : '選取多件') + '</button><button class="ig-btn" data-g="ar-series">我的展覽</button></div>';
      if (Q.sel) h += '<div class="iga-mb"><span>已選 ' + Q.sel.length + ' 件</span><button data-g="ar-bexport">批量匯出</button><button data-g="ar-bfolder">移到資料夾</button><button data-g="ar-bseries">加入展覽</button><button data-g="ar-block">鎖定</button><button data-g="ar-bdel">刪除</button></div><div id="iga-bx"></div>';
      h += show.length ? '<div class="iga-grid">' + show.map(function (x) {
        var lk = x.locked && !isUnlocked(), img = x.cover || x.thumbnail;
        return '<button class="iga-card' + (Q.sel && Q.sel.indexOf(x.id) >= 0 ? ' sel' : '') + '"' + (Q.sel ? ' aria-pressed="' + (Q.sel.indexOf(x.id)>=0) + '"' : '') + ' data-g="ar-open" data-v="' + esc(x.id) + '" aria-label="' + esc(noStr(x.no) + ' ' + (lk ? '已鎖定的作品' : titleOf(x))) + '"><span class="iga-img">' + (lk ? '<i class="iga-lock"><svg viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="1.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>私密</i>' : (img ? '<img src="' + esc(img) + '" alt="">' : '')) + '</span>' +
          '<span class="iga-meta"><b>' + noStr(x.no) + '</b>' + (x.fav ? '<em>★</em>' : '') + '<span class="iga-nm">' + (lk ? '已鎖定' : esc(titleOf(x))) + '</span><span class="iga-sub">' + (lk?'':esc((x.finish || '') + (x.finish ? ' · ' : '') + (HBY[x.hall] ? HBY[x.hall].zh : ''))) + '</span><span class="iga-sub">' + fmt(x.createdAt) + (!lk && x.series ? ' · ' + esc(labelFor(x,x.series)) : '') + '</span></span></button>';
      }).join('') + '</div>' : '<p class="ig-p" style="color:var(--sub)">' + (a.length ? '沒有符合的作品。' : '還沒有收藏。在展館裡按「收藏」，會連同當下的快照與美化設定一起收進來。') + '</p>';
      IGX.openSheet(h, '典藏', true, { opaque: true });
      var sb = document.querySelector('#igsheet .ig-sheet'); if (keep && sb) sb.scrollTop = keep;
      if (caret!=null) {
        var search=wrap.querySelector('[data-f="q"]');
        if (search) {search.focus({preventScroll:true});search.setSelectionRange(caret,caret);}
      }
    });
  }
  function sheetTop() { var sb = document.querySelector('#igsheet .ig-sheet'); return sb ? sb.scrollTop : 0; }
  wrap.addEventListener('change', function (e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'); if (!f) return;
    if (f === 'q') return;
    if (f in Q) { Q[f] = t.value; openColl(); return; }
    if (f === 'cover') { var file = t.files && t.files[0]; if (file) setCover(file); return; }
    if (f === 'a-name') { window.IGXarSet('artworkName', t.value); return; }
    if (f === 'a-tags') { window.IGXarSet('tags', t.value); return; }
    if (f === 'a-folder' || f === 'a-series') { saveField(f === 'a-folder' ? 'folder' : 'series', t.value); }
  });
  var qT = null;
  wrap.addEventListener('input', function (e) {
    var t = e.target, f = t.getAttribute && t.getAttribute('data-f'); if (!f) return;
    if (f === 'q' && !e.isComposing) {
      Q.q=t.value;clearTimeout(qT);
      qT=setTimeout(function(){
        if (!t.isConnected) return;
        var pos=t.selectionStart;
        openColl(0,pos);
      },160);
    }
    else if (f === 'cap') { capInput(t); }
  });
  H['ar-multi'] = function () { Q.sel = Q.sel ? null : []; openColl(sheetTop()); };
  H['ar-open'] = function (b, id) {
    var x=byId(id);
    if (!x || (b && !b.isConnected)) return;
    if (!accessible(x)) { askPin(function(){H['ar-open'](null,id);});return; }
    if (Q.sel) {
      if (savingBatch) return;
      var i=Q.sel.indexOf(id);
      if (i>=0) Q.sel.splice(i,1);else Q.sel.push(id);
      // Only the pressed tile, counter and pending action change.
      // No new list read, layout or image decoding per selection.
      var label=wrap.querySelector('.iga-mb > span');
      if (!b || !label) { openColl(sheetTop());return; }
      label.textContent='已選 '+Q.sel.length+' 件';
      b.classList.toggle('sel',i<0);
      b.setAttribute('aria-pressed',String(i<0));
      deleteChoice=null;note('');
      return;
    }
    var version=++archView, source=b || document.getElementById('iga-pin');
    return getOne('coll',id).then(function(data){
      if (version!==archView || !currentProfile() || (source && !source.isConnected)) return;
      var row=norm(data);
      if (!accessible(row) || x.cid!==row.cid) { openColl();return; }
      Object.assign(x,row);
      openDetail(id);
    });
  };
  var cur = null;
  function byId(id) { return all.filter(function (y) { return y.id === id; })[0]; }
  function openDetail(id) {
    var version=++archView;clearTimeout(qT);deleteChoice=null;
    var x = byId(id); if (!accessible(x)) { openColl(); return; }
    cur = id;
    seriesList().then(function (rows) {
      if (version!==archView || cur!==id || !currentProfile() || !accessible(x)) return;
      var ser=rows.map(function(s){return s.name;});
      SERIES_DEFAULT.forEach(function(n){if(ser.indexOf(n)<0)ser.push(n);});
      if(x.series && ser.indexOf(x.series)<0)ser.push(x.series);
      var folders=Object.create(null);
      all.filter(accessible).forEach(function(y){if(y.folder)folders[y.folder]=labelFor(y,y.folder);});
      var img = x.cover || x.thumbnail;
      var h = '<div class="ig-k">' + noStr(x.no) + '</div>' +
        '<div class="iga-hero">' + (img ? '<img src="' + esc(img) + '" alt="' + esc(titleOf(x)) + '">' : '') + '</div>' +
        '<label class="iga-f"><span>作品名稱</span><input type="text" data-f="a-name" value="' + esc(titleOf(x)) + '" maxlength="40"></label>' +
        '<dl class="iga-dl"><dt>編號</dt><dd>' + noStr(x.no) + '</dd><dt>展館</dt><dd>' + esc(HBY[x.hall] ? HBY[x.hall].zh : '') + '</dd><dt>材質</dt><dd>' + esc(x.finish || '—') + '</dd><dt>角色</dt><dd>' + esc(ownerName(x)) + '</dd><dt>日期</dt><dd>' + fmt(x.createdAt) + '（快照 ' + fmt(x.at) + '）</dd><dt>資料</dt><dd>' + (x.legacy ? '舊版收藏：只有數值，沒有美化設定' : '快照與美化設定各自存放，可重新載入') + '</dd></dl>' +
        '<label class="iga-f"><span>標籤（用逗號分開）</span><input type="text" data-f="a-tags" value="' + esc(labelFor(x,(x.tags || []).join('，'))) + '" maxlength="60"></label>' +
        sel('a-folder', '資料夾', x.folder || '', [['', '（無）']].concat(Object.keys(folders).map(function (k) { return [k, folders[k]]; }))) +
        '<div class="iga-new"><input type="text" placeholder="新資料夾名稱" id="iga-nf" maxlength="20" aria-label="新資料夾名稱"><button class="ig-btn" data-g="ar-newfolder">新增並放入</button></div>' +
        sel('a-series', '展覽系列', x.series || '', [['', '（無）']].concat(ser.map(function (k) { return [k, labelFor(x,k)]; }))) +
        '<div class="igs-row" role="group"><span>收藏星號</span><button class="ig-chip' + (x.fav ? ' on' : '') + '" data-g="ar-fav" aria-pressed="' + !!x.fav + '">' + (x.fav ? '已收藏' : '加入收藏') + '</button></div>' +
        '<button class="igs-row" data-g="ar-lock" role="switch" aria-checked="' + !!x.locked + '"><span>私密鎖定（要輸入密碼才能打開）</span><i class="igs-sw' + (x.locked ? ' on' : '') + '" aria-hidden="true"></i></button>' +
        '<div class="igs-row"><span>自訂封面</span><label class="ig-btn" style="height:44px">選一張圖<input type="file" accept="image/*" data-f="cover" hidden></label></div>' + (x.cover ? '<button class="ig-chip" data-g="ar-uncover" style="margin-top:6px">還原成作品縮圖</button>' : '') +
        '<div class="igs-btns"><button class="ig-btn pri" data-g="ar-reopen">重新展出（原展館與美化設定）</button></div>' +
        '<div class="igs-k" style="margin-top:14px">換一座展館重新渲染（同一份快照）</div><div class="ig-row" style="margin-top:8px">' + IGX.HALLS.filter(function (hh) { return hh.open && hh.k !== x.hall; }).map(function (hh) { return '<button class="ig-chip" data-g="ar-rehall" data-v="' + hh.k + '">' + esc(hh.zh) + '</button>'; }).join('') + '</div>' +
        '<div class="igs-btns"><button class="ig-btn" data-g="ar-export1">匯出這件作品…</button><button class="ig-btn" data-g="ar-back">回到圖錄</button><button class="ig-btn" data-g="ar-del">刪除這件作品</button></div><div id="iga-cf"></div>';
      IGX.openSheet(h, '作品', true, { opaque: true });
    });
  }
  window.IGXarSet = function (k, v) {
    var x = byId(cur); if (!x) return;
    if (k === 'tags') v = String(v).split(/[,，、\s]+/).filter(Boolean).slice(0, 8);
    saveField(k, k === 'artworkName' ? (String(v).trim() || x.artworkName) : v, true);
  };
  // Reload the latest record in the same transaction as the field update.
  // A stale editor may not re-create a deleted item, unlock it, overwrite
  // another tab's cover or manufacture a different role association.
  function changeWorks(items,key,value,newSeries,valid){
    if (!items.length || !['artworkName','tags','folder','series','cover','fav','locked'].includes(key))
      return Promise.reject(Error('selection'));
    return transact(newSeries?['coll','series']:['coll'],'readwrite',function(t,read){
      var coll=t.objectStore('coll'), changed=[];
      if (newSeries) {
        var now=Date.now();
        t.objectStore('series').add({id:'s'+now,name:value,at:now});
      }
      items.forEach(function(item){
        read(coll.get(item.id),function(data){
          var row=norm(data);
          if (!accessible(row) || row.cid!==item.cid || !!row.locked!==!!item.locked ||
              row.snapshotId!==item.snapshotId || row.presetId!==item.presetId ||
              JSON.stringify(row[key])!==JSON.stringify(item[key])) throw Error('changed');
          row[key]=value;
          row.revision=(Number(row.revision)||0)+1;
          coll.put(row);
          changed.push([item,row]);
        });
      });
      return function(){return changed;};
    },valid).then(function(changes){
      if (currentProfile()) changes.forEach(function(pair){Object.assign(pair[0],pair[1]);});
    });
  }
  function saveField(k, v, quiet) {
    var x=byId(cur), panel=wrap.querySelector('.iga-hero, #iga-pin');
    if (!accessible(x)) return Promise.resolve(false);
    function here(){return panel && panel.isConnected && cur===x.id;}
    return changeWorks([x],k,v).then(function(){
      if (!currentProfile()) return false;
      if (k==='locked' && v) {
        unlockedAt=0;
        if (here()) openColl();
        toast('已鎖定作品');
      } else if (!quiet && here()) openDetail(x.id);
      return true;
    },function(){
      if (!currentProfile()) return false;
      toast('這次修改未儲存，請重新確認後再試');
      if (here() && !quiet) openColl();
      return false;
    });
  }
  var savingBatch=false;
  function changeSelection(k,v,create){
    var selection=Q.sel, items=selItems(), panel=wrap.querySelector('.iga-mb, #iga-pin');
    if (!items.length || !panel) { toast('先選幾件'); return; }
    if (savingBatch) return;
    function valid() {
      return panel.isConnected && Q.sel===selection && selection.length===items.length &&
        items.every(function(x,i){return accessible(x) && x.id===selection[i];});
    }
    savingBatch=true;
    return changeWorks(items,k,v,create,valid).then(function(){
      if (!currentProfile()) return;
      var here=valid();
      if (k==='locked') unlockedAt=0;
      if (here) { Q.sel=null; openColl(); }
      toast('已更新 '+items.length+' 件作品');
    },function(){
      if (!currentProfile()) return;
      toast('未更新所選作品，請重新確認後再試');
      if (panel.isConnected) openColl();
    }).finally(function(){savingBatch=false;});
  }
  H['ar-back'] = function () { askPin.cb=null;openColl(); };
  H['ar-newfolder'] = function () { var n = (document.getElementById('iga-nf').value || '').trim(); if (!n) { toast('先打資料夾名稱'); return; } saveField('folder', n); };
  H['ar-fav'] = function () { var x = byId(cur); if (x) saveField('fav', !x.fav); };
  H['ar-reopen'] = function () { var x = byId(cur); if (!x) return; IGX.closeSheet(); setTimeout(function () { reopen(x); }, 320); };
  H['ar-rehall'] = function (b, v) { var x = byId(cur); if (!x) return; IGX.closeSheet(); setTimeout(function () { reopen(x, v); }, 320); };
  H['ar-del'] = function () { chooseDelete(false); };
  H['ar-dcancel'] = function () { deleteChoice=null; var c = document.getElementById('iga-cf'); if (c) c.innerHTML = ''; };
  H['ar-del-ok'] = confirmDelete;
  H['ar-uncover'] = function () { saveField('cover', ''); };
  function setCover(file) {
    var item=byId(cur), panel=wrap.querySelector('.iga-hero');
    function valid(){return panel?.isConnected && currentProfile() && item && item.id===cur && accessible(item);}
    var fr=new FileReader();
    fr.onerror=function(){if(valid())toast('封面讀取失敗，請重試');};
    fr.onload = function () {
      if (!valid()) return;
      var im = new Image(); im.onload = function () {
        if (!valid()) return;
        var c = document.createElement('canvas'); c.width = 320; c.height = 400; var cx = c.getContext('2d'), k = Math.max(320 / im.width, 400 / im.height);
        cx.drawImage(im, (320 - im.width * k) / 2, (400 - im.height * k) / 2, im.width * k, im.height * k);
        saveField('cover',c.toDataURL('image/jpeg',0.82)).then(function(ok){if(ok) toast('封面換好了');});
      }; im.onerror = function () { toast('這張圖打不開'); }; im.src = fr.result;
    };
    fr.readAsDataURL(file);
  }
  // 私密鎖定：本機 PIN（只擋住旁人翻看，不是加密）
  function askPin(done, setMode) {
    var has = lsGet('warmth.gallery.pin', null);
    if (!has && (!setMode || all.some(function(x){return x.locked;}))) {
      toast('找不到私密鎖設定，無法存取已鎖定的作品');return;
    }
    var set=!has;
    var h = '<div class="ig-k">私密</div><div class="ig-h">' + (set ? '設定四到六位數密碼' : '輸入密碼') + '</div><p class="ig-note" style="margin-top:6px">' + (set ? '密碼只存在這台裝置上，用來擋住旁人翻看鎖定的作品；忘記密碼只能清空收藏。' : '解鎖後五分鐘內不用再輸入。') + '</p>' +
      '<input class="iga-pin" id="iga-pin" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="密碼">' + (set ? '<input class="iga-pin" id="iga-pin2" type="password" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="再輸入一次">' : '') +
      '<p class="ig-note" id="iga-pe" style="color:#E6A3A3"></p><div class="ig-foot2"><button class="ig-btn" data-g="ar-back">取消</button><button class="ig-btn pri" data-g="ar-pin-ok">確定</button></div>';
    IGX.openSheet(h, '密碼', false); askPin.cb = done; askPin.set = set;
    setTimeout(function () { var i = document.getElementById('iga-pin'); if (i) i.focus(); }, 350);
  }
  H['ar-pin-ok'] = function () {
    var a = (document.getElementById('iga-pin') || {}).value || '', e = document.getElementById('iga-pe');
    if (!e || !currentProfile() || !askPin.cb) return;
    if (!/^\d{4,6}$/.test(a)) { e.textContent = '要四到六位數字'; return; }
    if (askPin.set) { var b = (document.getElementById('iga-pin2') || {}).value || ''; if (a !== b) { e.textContent = '兩次不一樣'; return; } if (lsGet('warmth.gallery.pin',null) || !lsSet('warmth.gallery.pin',pinHash(a))) {e.textContent='設定沒有儲存，請重試';return;} }
    else if (pinHash(a) !== lsGet('warmth.gallery.pin', null)) { e.textContent = '密碼不對'; return; } else unlockedAt = Date.now();
    var cb = askPin.cb; askPin.cb = null; if (cb) cb();
  };
  H['ar-lock'] = function () {
    var x = byId(cur); if (!x) return;
    if (x.locked) return saveField('locked',false);
    var lockIt=function(){if(cur===x.id) return saveField('locked',true);};
    if (!lsGet('warmth.gallery.pin', null)) askPin(lockIt, true); else lockIt();
  };
  // 批量操作
  function selItems() { return (Q.sel || []).map(byId).filter(Boolean); }
  function note(msg) { var b = document.getElementById('iga-bx'); if (b) b.innerHTML = msg; }
  // Read every selected work and its related records in one snapshot.
  // Authentication, selection, lock and ownership must still match at commit.
  function exportRows(ids,valid) {
    return transact(workStores,'readonly',function(t,read){
      var rows=new Array(ids.length);
      function request(store,key,consume) {
        read(t.objectStore(store).get(key),function(data){
          if (!data) throw Error('missing');
          consume(data);
        });
      }
      ids.forEach(function(id,index){
        request('coll',id,function(data) {
          var x=norm(data);
          if (!accessible(x)) throw Error('locked');
          var row=rows[index]={art:x,snapshot:null,preset:null};
          if (x.snapshotId) request('snaps',x.snapshotId,function(s){
            if (s.characterId && x.cid && x.cid!==s.characterId) throw Error('owner');
            row.snapshot=s;
          });
          if (x.presetId) request('presets',x.presetId,function(p){row.preset=p;});
        });
      });
      return function(){
        if (!valid() || rows.some(function(r){return !accessible(r.art);})) throw Error('changed');
        return rows;
      };
    },valid);
  }
  function publicWork(row) {
    var x=row.art, s=row.snapshot, c={};
    // Local snapshot IDs include the character ID. Do not copy arbitrary
    // extensions, event IDs, thumbnails or the per-character seed into metadata.
    ['id','artworkId','no','createdAt','hall','day','at','v','finish','fav','locked','legacy',
     'privacySettings','presetId','exportSettings'].forEach(function(k) { if (x[k]!==undefined) c[k]=x[k]; });
    c.artworkName=redact(x,x.artworkName);
    c.tags=(x.tags||[]).map(function(t){return redact(x,t);});
    c.folder=redact(x,x.folder);
    c.series=redact(x,x.series);
    return {
      artwork:c,
      snapshot:s?{schemaVersion:s.schemaVersion||2,characterId:null,snapshotId:null,
        timestamp:s.timestamp,values:s.values,sourceType:s.sourceType||'derived',generationSeed:null,eventReferences:[]}:
        (x.v ? {timestamp:x.at,values:x.v} : null),
      preset:row.preset,
      thumbnail:x.locked?null:x.thumbnail
    };
  }
  var exporting=false;
  H['ar-bexport'] = function (button) {
    var ids=(Q.sel||[]).slice();
    if (!ids.length) { toast('先選幾件'); return; }
    if (exporting || button?.disabled || !currentProfile()) return;
    var selection=Q.sel;
    var valid=function(){
      return currentProfile() && (!button || button.isConnected) && Q.sel===selection &&
        ids.length===selection.length && ids.every(function(id,i){return id===selection[i];});
    };
    exporting=true;
    if (button) button.disabled=true;
    return exportRows(ids,valid).then(function(rows){
      var bundle=rows.map(publicWork);
      if (!valid()) throw Error('changed');
      dlText('心象典藏-' + bundle.length + '件.json', JSON.stringify({
        schema:'warmth.inner-gallery.collection',schemaVersion:2,exportedAt:Date.now(),notice:WS.NOTICE,
        privacy:'不含聊天內容或角色編號，鎖定的作品不附縮圖',items:bundle
      },null,1));
      bundle.filter(function(x){return x.thumbnail;}).slice(0,8).forEach(function(x,k){
        setTimeout(function(){
          if (valid()) dlUrl(noStr(x.artwork.no)+'.jpg',x.thumbnail);
        },400+k*500);
      });
      toast('已匯出 '+bundle.length+' 件的資料');
    }).catch(function(){
      if (currentProfile()) toast('無法完整匯出，請確認作品及解鎖狀態後重試');
    }).finally(function(){exporting=false;if(button)button.disabled=false;});
  };
  H['ar-bfolder'] = function () { note('<div class="iga-new"><input type="text" id="iga-bf" placeholder="資料夾名稱" maxlength="20" aria-label="資料夾名稱"><button class="ig-btn" data-g="ar-bfolder-ok">放進去</button></div>'); };
  H['ar-bfolder-ok']=function(){
    var name=document.getElementById('iga-bf')?.value.trim();
    if (name) return changeSelection('folder',name);
  };
  H['ar-bseries'] = function () {
    seriesList().then(function (r) {
      var names = r.map(function (s) { return s.name; }); SERIES_DEFAULT.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); });
      note('<div class="ig-row" style="margin-top:8px">' + names.map(function (n) { return '<button class="ig-chip" data-g="ar-bseries-ok" data-v="' + esc(n) + '">' + esc(labelFor(null,n)) + '</button>'; }).join('') + '</div><div class="iga-new"><input type="text" id="iga-bs" placeholder="新的展覽名稱" maxlength="20" aria-label="新的展覽名稱"><button class="ig-btn" data-g="ar-bseries-new">建立並加入</button></div>');
    });
  };
  H['ar-bseries-ok']=function(b,name){return changeSelection('series',name);};
  H['ar-bseries-new']=function(){
    var name=document.getElementById('iga-bs')?.value.trim();
    if (name) return changeSelection('series',name,true);
  };
  H['ar-block'] = function () {
    if (!Q.sel?.length) { toast('先選幾件');return; }
    var go=function(){return changeSelection('locked',true);};
    if (!lsGet('warmth.gallery.pin', null)) askPin(go, true); else go();
  };
  H['ar-bdel'] = function () { chooseDelete(true); };
  H['ar-bx-cancel'] = function () { deleteChoice=null;note(''); };
  H['ar-bdel-ok'] = confirmDelete;
  // 我的展覽
  H['ar-series'] = function () {
    Promise.all([seriesList(), list()]).then(function (r) {
      var names = r[0].map(function (s) { return s.name; }); SERIES_DEFAULT.forEach(function (n) { if (names.indexOf(n) < 0) names.push(n); }); r[1].filter(accessible).forEach(function (x) { if (x.series && names.indexOf(x.series) < 0) names.push(x.series); });
      var h = '<div class="ig-k">我的展覽</div><div class="ig-h">自訂展覽系列</div><p class="ig-note" style="margin-top:6px">把作品編成自己的展覽，例如《無聲的午夜》。在作品頁或批量選取裡加入。</p>' +
        names.map(function (n) { var m = r[1].filter(function (x) { return accessible(x) && x.series === n; }); var c = m.filter(function (x) { return !x.locked && (x.cover || x.thumbnail); })[0]; return '<button class="iga-ex" data-g="ar-ex" data-v="' + esc(n) + '"><span class="iga-exi">' + (c ? '<img src="' + esc(c.cover || c.thumbnail) + '" alt="">' : '') + '</span><span><b>《' + esc(labelFor(m[0],n)) + '》</b><em>' + m.length + ' 件</em></span></button>'; }).join('') +
        '<div class="iga-new"><input type="text" id="iga-ns" placeholder="新的展覽名稱" maxlength="20" aria-label="新的展覽名稱"><button class="ig-btn" data-g="ar-ex-new">建立</button></div><div class="igs-btns"><button class="ig-btn" data-g="ar-back">回到圖錄</button></div>';
      IGX.openSheet(h, '我的展覽', true, { opaque: true });
    });
  };
  H['ar-ex'] = function (b, v) { Q.series = v; Q.hall = ''; Q.cid = ''; Q.folder = ''; Q.q = ''; openColl(); };
  H['ar-ex-new']=function(button){
    var n=document.getElementById('iga-ns')?.value.trim();
    if (!n || button.disabled) return;
    button.disabled=true;
    var now=Date.now();
    return tx('series','readwrite',function(st){st.add({id:'s'+now,name:n,at:now});})
      .then(function(){if(button.isConnected && currentProfile())H['ar-series']();},
        function(){if(button.isConnected && currentProfile())toast('建立展覽失敗，請稍後重試');})
      .finally(function(){button.disabled=false;});
  };
  H['ar-export1'] = function () { var x = byId(cur); if (!x) return; IGX.closeSheet(); setTimeout(function () { reopen(x).then(function (ready) { if (!ready) return; setTimeout(function () { if (!currentProfile() || !accessible(x) || (x.cid && x.cid!==S.cid)) return; cap.art = x; openCapture(); }, 900); }); }, 320); };

  function dlUrl(name, url) { var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { a.remove(); }, 800); }
  function dlText(name, text, type) { var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: type || 'application/json' })); a.download = name; document.body.appendChild(a); a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); }

  // ---------- 藝術攝影 CAPTURE STUDIO ----------
  var TYPES = [
    ['square', '正方形藝術卡', 2048, 2048, 'PNG'], ['wall', '手機桌布', 1440, 3200, 'PNG'], ['desk', '電腦桌布', 3840, 2160, 'PNG'], ['char', '角色收藏卡', 1600, 2400, 'PNG'],
    ['social', '社群分享圖', 1080, 1350, 'PNG'], ['alpha', '透明背景展品', 2048, 2048, 'PNG'], ['video', '動態藝術', 720, 900, 'WebM／MP4'], ['preset', '個人美化方案', 0, 0, 'JSON']
  ];
  var cap = { type: 'social', name: false, vals: false, title: true, fov: 34, exp: 1, oy: 0, dof: 0, guide: 'none', art: null, secs: 6 };
  function applyLive() {
    var c = window.IG3D && window.IG3D.ctx(); if (!c) return;
    c.cam.fov = cap.fov; c.cam.updateProjectionMatrix(); c.r.toneMappingExposure = cap.exp;
    c.cam.setViewOffset(c.el.clientWidth || 390, c.el.clientHeight || 470, 0, -cap.oy * (c.el.clientHeight || 470), c.el.clientWidth || 390, c.el.clientHeight || 470);
    var st = document.getElementById('igstage'), g = st && st.querySelector('.igc-guide');
    if (cap.guide === 'none') { if (g) g.remove(); } else { if (!g) { g = document.createElement('div'); g.className = 'igc-guide'; g.setAttribute('aria-hidden', 'true'); st.appendChild(g); } g.setAttribute('data-k', cap.guide); }
    var dof = st && st.querySelector('.igc-dof'); if (cap.dof > 0) { if (!dof) { dof = document.createElement('div'); dof.className = 'igc-dof'; dof.setAttribute('aria-hidden', 'true'); st.appendChild(dof); } dof.style.setProperty('--b', (cap.dof / 100 * 3).toFixed(2) + 'px'); } else if (dof) dof.remove();
  }
  function resetLive() {
    var c = window.IG3D && window.IG3D.ctx(); var st = document.getElementById('igstage');
    ['.igc-guide', '.igc-dof'].forEach(function (q) { var e = st && st.querySelector(q); if (e) e.remove(); });
    if (!c) return; c.cam.fov = 34; c.cam.clearViewOffset(); c.cam.updateProjectionMatrix(); c.r.toneMappingExposure = S.day ? 1.25 : 1.05;
  }
  H.sheet_closed = function () {
    ++archView;clearTimeout(qT);cur=null;deleteChoice=null;askPin.cb=null;
    all=[];Q.sel=null;
    if (cap.open) { cap.open = false; cap.art = null; resetLive(); } };
  function capInput(t) {
    var k = t.getAttribute('data-r2'); if (!k) { k = t.getAttribute('data-f'); }
    var m = { 'cap-fov': 'fov', 'cap-exp': 'exp', 'cap-oy': 'oy', 'cap-dof': 'dof' }, key = m[t.getAttribute('data-r2')]; if (!key) return;
    var v = +t.value; cap[key] = key === 'exp' ? v / 100 : key === 'oy' ? v / 100 : v; var em = t.parentNode.querySelector('em'); if (em) em.textContent = key === 'fov' ? v + '°' : key === 'exp' ? (v / 100).toFixed(2) : key === 'oy' ? (v > 0 ? '+' : '') + v : v;
    applyLive();
  }
  wrap.addEventListener('input', function (e) { var t = e.target; if (t.getAttribute && t.getAttribute('data-r2')) capInput(t); });
  function slider(k, label, min, max, val, show) { return '<label class="igs-rg"><span>' + label + '<em>' + show + '</em></span><input type="range" min="' + min + '" max="' + max + '" value="' + val + '" data-r2="' + k + '" aria-label="' + label + '"></label>'; }
  function openCapture() {
    cap.open = true; var T = TYPES.filter(function (t) { return t[0] === cap.type; })[0];
    var h = '<div class="ig-k">藝術攝影</div><div class="ig-h">把這件作品帶走</div>' +
      '<p class="ig-note" style="margin-top:4px">拖曳上方作品選相機角度；下面調焦距、曝光、位置與景深。</p>' +
      '<div class="igs-k" style="margin-top:12px">規格</div><div class="igc-types">' + TYPES.map(function (t) { return '<button class="igc-t' + (cap.type === t[0] ? ' on' : '') + '" data-g="cp-type" data-v="' + t[0] + '" aria-pressed="' + (cap.type === t[0]) + '"><b>' + t[1] + '</b><small>' + (t[2] ? t[2] + '×' + t[3] + ' ' : '') + t[4] + '</small></button>'; }).join('') + '</div>' +
      (cap.type === 'preset' ? '<p class="ig-note">把目前的材質、光影、背景、展台、粒子、排版與動畫存成 JSON，可分享；不含任何角色資料或聊天內容。</p>' :
        '<div class="igs-k" style="margin-top:14px">攝影</div>' + slider('cap-fov', '焦距（視角）', 20, 55, cap.fov, cap.fov + '°') + slider('cap-exp', '曝光', 60, 160, Math.round(cap.exp * 100), cap.exp.toFixed(2)) + slider('cap-oy', '作品位置（上下）', -25, 25, Math.round(cap.oy * 100), (cap.oy > 0 ? '+' : '') + Math.round(cap.oy * 100)) + slider('cap-dof', '景深（邊緣虛化）', 0, 100, cap.dof, cap.dof) +
        '<div class="igs-k" style="margin-top:10px">構圖參考線</div>' + '<div class="ig-row" data-wk-capsule="ig-guide" data-wk-capsule-on="#igroot[data-hall=midnight] .on" style="margin-top:6px">' + [['none', '無'], ['thirds', '三分法'], ['center', '置中']].map(function (g) { return '<button class="ig-chip' + (cap.guide === g[0] ? ' on' : '') + '" data-g="cp-guide" data-v="' + g[0] + '">' + g[1] + '</button>'; }).join('') + '</div>' +
        (cap.type === 'alpha' ? '<p class="ig-note">透明背景只留作品本身（午夜序曲、黑色雕塑）；液態銀河與玻璃花房的場景和作品是一體的，會保留它們自己的底。</p>' : '') +
        (cap.type === 'video' ? slider('cap-sec', '長度', 3, 12, cap.secs, cap.secs + ' 秒').replace('data-r2="cap-sec"', 'data-r2="cap-sec" data-sec="1"') : '') +
        '<div class="igs-k" style="margin-top:12px">卡面上要放什麼（預設都不放，保護私人資料）</div>' +
        '<button class="igs-row" data-g="cp-opt" data-v="title" role="switch" aria-checked="' + cap.title + '"><span>作品名稱、展館、編號、日期</span><i class="igs-sw' + (cap.title ? ' on' : '') + '"></i></button>' +
        '<button class="igs-row" data-g="cp-opt" data-v="name" role="switch" aria-checked="' + cap.name + '"><span>角色名稱</span><i class="igs-sw' + (cap.name ? ' on' : '') + '"></i></button>' +
        '<button class="igs-row" data-g="cp-opt" data-v="vals" role="switch" aria-checked="' + cap.vals + '"><span>狀態數值（最突出的三項）</span><i class="igs-sw' + (cap.vals ? ' on' : '') + '"></i></button>') +
      '<p class="ig-note">匯出的圖不含聊天內容或私人資料。' + (T && T[0] === 'video' ? (window.MediaRecorder ? '' : ' 這個瀏覽器不支援影片錄製。') : '') + '</p>' +
      (cap.type === 'wall' ? '<div class="igs-btns"><button class="ig-btn" data-g="cp-wall">設為 WARMTH OS 桌布（靜態）</button></div><p class="ig-note">動態桌布（視差、慢速旋轉）需要主畫面的桌布層配合，目前只做靜態；寫進桌布後回到主畫面就看得到。</p>' : '') + '<div class="ig-foot2"><button class="ig-btn" data-g="close">取消</button><button class="ig-btn pri" data-g="cp-go">' + (cap.type === 'video' ? '錄製並下載' : cap.type === 'preset' ? '匯出 JSON' : '匯出 PNG') + '</button></div>';
    IGX.openSheet(h, '匯出', true);
    wrap.classList.add('igc-cap'); applyLive();
  }
  H['cp-type'] = function (b, v) { cap.type = v; var st = sheetTop(); openCapture(); var sb = document.querySelector('#igsheet .ig-sheet'); if (sb) sb.scrollTop = st; };
  H['cp-guide'] = function (b, v) { cap.guide = v; applyLive(); b.parentNode.querySelectorAll('.ig-chip').forEach(function (x) { x.classList.toggle('on', x === b); }); };
  H['cp-opt'] = function (b, v) { cap[v] = !cap[v]; b.setAttribute('aria-checked', cap[v]); b.querySelector('.igs-sw').classList.toggle('on', cap[v]); };
  var origCapInput = capInput;
  capInput = function (t) { if (t.getAttribute('data-sec')) { cap.secs = +t.value; var em = t.parentNode.querySelector('em'); if (em) em.textContent = t.value + ' 秒'; return; } origCapInput(t); };

  function hideName() { return !cap.name; }
  function cardText(x, u, w, y0, o) {
    var Hh = HBY[S.hall], art = cap.art, no = art ? art.no : peekNo(), noLab = noStr(no) + (art ? '' : '（預覽）');
    var name = (art ? titleOf(art) : (S.hideName || hideName() ? '' : S.ch.name + ' · ') + Hh.zh);
    if (art && !cap.name) name = Hh.zh + ' · ' + noStr(no);
    var d = new Date(art ? art.createdAt : Date.now());
    x.textAlign = o && o.center ? 'center' : 'left'; var X = o && o.center ? w / 2 : (o && o.x != null ? o.x : 80 * u);
    x.fillStyle = Hh.sw[4]; x.font = '500 ' + Math.round(22 * u) + 'px "JetBrains Mono", monospace';
    x.fillText('INNER GALLERY · ' + Hh.en.toUpperCase() + (cap.title ? ' · ' + noLab : ''), X, y0);
    var y = y0;
    if (cap.title) { x.fillStyle = '#F2F4F8'; x.font = '600 ' + Math.round(52 * u) + 'px "Noto Serif TC","Songti TC",serif'; x.fillText(name, X, y0 + 72 * u); y = y0 + 72 * u; x.fillStyle = 'rgba(255,255,255,.62)'; x.font = '400 ' + Math.round(22 * u) + 'px "Noto Sans TC",sans-serif'; x.fillText((cap.name && !S.hideName ? S.ch.name + ' · ' : '') + Hh.zh + ' · ' + d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()), X, y0 + 112 * u); y = y0 + 112 * u; }
    if (cap.vals) {
      x.font = '500 ' + Math.round(24 * u) + 'px "JetBrains Mono", monospace';
      var vv = S.snap.values, idx = vv.map(function (v, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (a, b) { return vv[b] - vv[a]; }).slice(0, 3);
      idx.forEach(function (i, k) { x.fillStyle = DEFS[i].c; x.fillText(DEFS[i].en + '  ' + (vv[i] / 100).toFixed(2), X, y + (52 + k * 40) * u); });
    }
    return y;
  }
  function blurEdges(art, k) {   // 景深（近似）：整張模糊，再把中央用清晰版蓋回去
    var w = art.width, h = art.height, b = document.createElement('canvas'); b.width = w; b.height = h; var bx = b.getContext('2d');
    bx.filter = 'blur(' + Math.max(1, Math.round(w * 0.012 * k / 100 * 3)) + 'px)'; bx.drawImage(art, 0, 0); bx.filter = 'none';
    var s = document.createElement('canvas'); s.width = w; s.height = h; var sx = s.getContext('2d'); sx.drawImage(art, 0, 0); sx.globalCompositeOperation = 'destination-in';
    var g = sx.createRadialGradient(w / 2, h * 0.48, Math.min(w, h) * 0.16, w / 2, h * 0.48, Math.min(w, h) * 0.52); g.addColorStop(0, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = g; sx.fillRect(0, 0, w, h);
    bx.drawImage(s, 0, 0); return b;
  }
  function getArt(aw, ah, transparent) {
    var o = { fov: cap.fov, exposure: cap.exp, oy: cap.oy, transparent: !!transparent }, a = null;
    try { a = IGX.artCap(aw, ah, o); } catch (e) { a = null; }
    if (a && cap.dof > 0) a = blurEdges(a, cap.dof);
    return a;
  }
  function render(type, sc, plain) {
    sc = sc || 1;
    var T = TYPES.filter(function (t) { return t[0] === type; })[0], w = Math.round(T[2] * sc), h = Math.round(T[3] * sc), Hh = HBY[S.hall], u = w / 1080;
    var alpha = type === 'alpha', art, aw = w, ah = h, ax = 0, ay = 0;
    if (type === 'desk') { aw = Math.round(w * 0.6); ah = h; } else if (alpha) { aw = w; ah = h; } else if (type === 'wall') { ah = Math.round(h * 0.6); ay = Math.round(h * 0.16); } else if (type === 'char') { ah = Math.round(h * 0.68); } else if (type === 'square') { ah = Math.round(h * 0.76); } else { ah = Math.round(h * 0.7); }
    art = getArt(aw, ah, alpha); if (!art || !art.getContext) return null;
    var c = document.createElement('canvas'); c.width = w; c.height = h; var x = c.getContext('2d');
    if (!alpha) {
      IGX.paintBg(x, w, h);
      var ac = document.createElement('canvas'); ac.width = aw; ac.height = ah; var axx = ac.getContext('2d'); axx.drawImage(art, 0, 0, aw, ah);
      if (type !== 'desk') { axx.globalCompositeOperation = 'destination-in'; var mg = axx.createLinearGradient(0, 0, 0, ah); mg.addColorStop(0, 'rgba(0,0,0,0)'); mg.addColorStop(0.05, '#000'); mg.addColorStop(0.82, '#000'); mg.addColorStop(1, 'rgba(0,0,0,0)'); axx.fillStyle = mg; axx.fillRect(0, 0, aw, ah); }
      x.drawImage(ac, ax, ay, aw, ah);
      if (plain) { /* 桌布：只有作品，不放文字 */ }
      else if (type === 'desk') { cardText(x, u * 0.62, w, h * 0.42, { x: w * 0.64 }); }
      else { var y0 = ay + ah + (type === 'char' ? 60 : 44) * u; cardText(x, type === 'wall' ? u * 0.9 : u, w, y0, type === 'char' ? { center: true } : null); }
      if (!plain) { x.textAlign = type === 'char' ? 'center' : 'left'; x.fillStyle = 'rgba(255,255,255,.45)'; x.font = '400 ' + Math.round(20 * u * (type === 'desk' ? 0.62 : 1)) + 'px "Noto Sans TC",sans-serif';
      x.fillText('角色模擬參數，不是心理診斷 · ' + fmt(S.snap.at), type === 'char' ? w / 2 : type === 'desk' ? w * 0.64 : 80 * u, h - 56 * u); }
    } else x.drawImage(art, 0, 0, w, h);
    return c;
  }
  function recorder(seconds, label) {
    var types = ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm', 'video/mp4'], mt = '';
    if (!window.MediaRecorder) return { err: '這個瀏覽器不支援影片錄製（MediaRecorder）。可以改匯出 PNG，或換用 Chrome／Safari 較新的版本。' };
    for (var i = 0; i < types.length; i++) { try { if (MediaRecorder.isTypeSupported(types[i])) { mt = types[i]; break; } } catch (e) { /* 略過 */ } }
    var cv = document.createElement('canvas'); cv.width = 720; cv.height = 900;
    if (!cv.captureStream) return { err: '這個瀏覽器的畫布不支援錄影（captureStream）。' };
    var stream = cv.captureStream(30), rec; try { rec = mt ? new MediaRecorder(stream, { mimeType: mt, videoBitsPerSecond: 4e6 }) : new MediaRecorder(stream); } catch (e) { return { err: '開不了錄影器：' + e.message }; }
    var chunks = []; rec.ondataavailable = function (e) { if (e.data && e.data.size) chunks.push(e.data); };
    return { cv: cv, rec: rec, ext: /mp4/.test(mt || rec.mimeType) ? 'mp4' : 'webm', chunks: chunks };
  }
  // 影片的每一格：底色＋作品＋極簡字幕；label() 回傳字幕（延時藝術會寫「實際紀錄／視覺插值」）
  function paintVideoFrame(R, src, label) {
    var cv = R.cv, x = cv.getContext('2d'), w = cv.width, h = cv.height;
    IGX.paintBg(x, w, h); var sw = src.width, sh = src.height, k = Math.min(w / sw, (h * 0.84) / sh), dw = sw * k, dh = sh * k; x.drawImage(src, (w - dw) / 2, h * 0.04, dw, dh);
    var Hh = HBY[S.hall]; x.textAlign = 'left'; x.fillStyle = Hh.sw[4]; x.font = '500 15px "JetBrains Mono",monospace'; x.fillText('INNER GALLERY · ' + Hh.en.toUpperCase(), 36, h - 82);
    x.fillStyle = '#F2F4F8'; x.font = '600 26px "Noto Serif TC","Songti TC",serif'; x.fillText((cap.name && !S.hideName ? S.ch.name + ' · ' : '') + Hh.zh, 36, h - 46);
    x.fillStyle = 'rgba(255,255,255,.55)'; x.font = '400 14px "Noto Sans TC",sans-serif'; x.fillText(label || '角色模擬參數，不是心理診斷', 36, h - 20);
  }
  IGX.video = { recorder: recorder, paintFrame: paintVideoFrame };
  function doVideo() {
    var R = recorder(cap.secs); if (R.err) { toast(R.err); return; }
    var c = window.IG3D.ctx(), keep = c.state.auto, ps = c.state.ry; c.state.auto = true;
    var off = window.IG3D.onFrame(function (cvs) { paintVideoFrame(R, cvs, '角色模擬參數，不是心理診斷 · ' + fmt(S.snap.at)); });
    R.rec.onstop = function () { off(); c.state.auto = keep; var blob = new Blob(R.chunks, { type: R.ext === 'mp4' ? 'video/mp4' : 'video/webm' }); dlUrl('心象-' + HBY[S.hall].zh + '.' + R.ext, URL.createObjectURL(blob)); toast('已匯出動態藝術（' + R.ext.toUpperCase() + '，' + cap.secs + ' 秒）'); IGX.closeSheet(); };
    R.rec.start(); toast('錄製中…'); setTimeout(function () { try { R.rec.stop(); } catch (e) { /* 略過 */ } }, cap.secs * 1000);
  }
  H['cp-wall'] = function () {
    var c = null; try { c = render('wall', 0.5, true); } catch (e) { c = null; }
    if (!c) { toast('這台裝置畫不出桌布'); return; }
    var raw = null; try { raw = JSON.stringify({ v: 2, id: 'upload', bg: 'url("' + c.toDataURL('image/jpeg', 0.86) + '") center / cover no-repeat', blur: 0, dim: 0, orb: false }); } catch (e) { raw = null; }
    try { localStorage.setItem('warmth.wallpaper', raw); toast('已設為桌布；回到主畫面就會看到'); } catch (e) { toast('桌布太大，存不下'); }
  };
  H['cp-go'] = function () {
    if (!window.IG3D) return;
    if (cap.type === 'preset') {
      var p = makePreset(); p.presetId = presetKey(p); dlText('心象美化方案-' + HBY[S.hall].zh + '.json', JSON.stringify({ schema: 'warmth.inner-gallery.preset', schemaVersion: 2, notice: '只含呈現設定，不含角色資料、聊天內容或情緒歷史', preset: p }, null, 1));
      toast('已匯出美化方案 JSON（不含角色資料）'); IGX.closeSheet(); return;
    }
    if (cap.type === 'video') { doVideo(); return; }
    var T = TYPES.filter(function (t) { return t[0] === cap.type; })[0], c = null;
    try { c = render(cap.type); } catch (e) { c = null; }
    if (!c) { toast('這台裝置畫不出 ' + T[2] + '×' + T[3] + '，請換小一點的規格'); return; }
    c.toBlob(function (b) {
      var a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = '心象-' + (cap.name && !S.hideName ? S.ch.name + '-' : '') + HBY[S.hall].zh + '-' + T[1] + '.png'; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500); IGX.closeSheet(); toast('已匯出 ' + c.width + '×' + c.height + (cap.type === 'alpha' ? '（透明背景）' : ''));
    }, 'image/png');
  };
  IGX.over.favorite = favorite; IGX.over.coll = function () { openColl(); }; IGX.over.capture = openCapture;
  // 舊版按鈕保留相容
  H['coll-open'] = function (b, v) { H['ar-open'](b, v); };

  // ---------- 每日縮圖（心象日曆、桌面小工具共用；低頻、只在每天第一次進館時拍一張） ----------
  function dayKey(t) { var d = new Date(t); return d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate(); }
  function dailyShot() {
    if (!window.IG3D || !S.snap || S.view || !S.cid) return;
    var owner=S.cid, shot=S.snap, hall=S.hall, day=dayKey(Date.now()), k=owner+'|'+day;
    getOne('daily', k).then(function (r) {
      if (!currentProfile() || S.view || owner!==S.cid || shot!==S.snap || hall!==S.hall || day!==dayKey(Date.now())) return;
      var img = r ? r.img : null; if (!img) { try { img = thumb(96, 120); } catch (e) { img = null; } }
      if (!img) return;
      var v = S.snap.values, top = v.map(function (x, i) { return i; }).filter(function (i) { return i < 21; }).sort(function (a, b) { return v[b] - v[a]; }).slice(0, 4);
      var rec = { k: k, cid: S.cid, day: dayKey(Date.now()), at: Date.now(), img: img, top: top, vals: top.map(function (i) { return v[i]; }), values: v.slice() };
      // 每天只在第一次存；之後只更新桌面小工具用的「最新縮圖」
      if (!r) tx('daily','readwrite',function(store){store.add(rec);}).catch(function(){});
      lsSet('warmth.gallery.widget', { cid: S.cid, name: S.ch && !S.hideName ? S.ch.name : '', at: S.snap.at, updated: Date.now(), hall: S.hall, img: img, top: top.map(function (i, n) { return { zh: DEFS[i].zh, en: DEFS[i].en, c: DEFS[i].c, v: v[i] }; }), notice: WS.NOTICE });
    });
  }
  var _dm = null; H.mounted = function () { clearTimeout(_dm); _dm = setTimeout(dailyShot, 2800); };
  function daily(cid) {
    var prefix=String(cid)+'|';
    return tx('daily','readonly',function(st){
      return st.getAll(IDBKeyRange.bound(prefix,prefix+'\uffff'));
    }).then(function(a){return a.filter(function(x){return x.cid===cid;});},function(){return [];});
  }

  IGX.archive = { db: db, titleOf: titleOf, labelFor: labelFor, list: list, count: count, prepareClear: prepareClear, clear: clear, get: getOne, put: put, del: del, makePreset: makePreset, applyPreset: applyPreset, reopen: reopen, daily: daily, dayKey: dayKey, noStr: noStr, peekNo: peekNo, dailyShot: dailyShot, thumb: thumb, applyLive: applyLive, resetLive: resetLive };
})();
