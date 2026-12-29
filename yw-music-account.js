/* 餘溫音樂私人資料：帳號隔離、一次性舊資料歸屬與首次雲端遷移。
   只複製資料，不刪除原始 localStorage 或 IndexedDB 內容。 */
(() => {
  "use strict";

  const MIGRATION_KEY = "yw_music_legacy_owner_v1";
  const CLOUD_MIGRATION_KEY = "yw_music_cloud_migration_v1";
  const DEMO_SOURCE_KEY = "yowen_demo_music_source_v1";
  const LEGACY_KEYS = [
    "yw_audio_v1",
    "yw_music_companion_v1",
    "yw_music_history_v1",
    "yw_music_pending_recs",
  ];
  let activeId = "";

  function readJson(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
  }
  function writeJson(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; }
  }
  function cleanId(value) {
    const id = String(value ?? "").trim();
    return id && id !== "undefined" && id !== "null" ? id : "";
  }
  function key(base, ownerId = activeId) {
    const id = cleanId(ownerId);
    return id ? `${base}:account:${encodeURIComponent(id)}` : "";
  }
  function marker() {
    const value = readJson(MIGRATION_KEY, null);
    return value && cleanId(value.ownerId) ? value : null;
  }
  function cloudMarker() {
    const value = readJson(CLOUD_MIGRATION_KEY, null);
    return value && cleanId(value.ownerId) ? value : null;
  }

  /* 全域只有一個 legacy 擁有者。即使之後登入其他帳號，也不能再認領舊資料。 */
  function claimLegacy(ownerId) {
    const id = cleanId(ownerId);
    if (!id) return null;
    let owned = marker();
    if (!owned) {
      owned = { ownerId: id, claimedAt: Date.now(), tracksMigratedAt: 0 };
      if (!writeJson(MIGRATION_KEY, owned)) return null;
      for (const base of LEGACY_KEYS) {
        try {
          const legacy = localStorage.getItem(base);
          const scoped = key(base, id);
          if (legacy !== null && localStorage.getItem(scoped) === null) {
            localStorage.setItem(scoped, legacy);
          }
        } catch { /* 儲存不可用時不清除舊資料，也不影響登入 */ }
      }
    }
    return owned;
  }

  /* 同裝置只有第一個 Supabase 帳號能複製目前 demo 帳號的私人音樂資料。 */
  function claimCloud(ownerId, sourceId = "") {
    const id = cleanId(ownerId);
    if (!id) return null;
    let owned = cloudMarker();
    if (owned) return owned;
    // Only the actual demo → cloud handoff authorizes a copy. A legacy
    // owner on a shared browser does not identify the new cloud user.
    const handoff = readJson(DEMO_SOURCE_KEY, null);
    const source = cleanId(sourceId) || (cleanId(handoff?.target) === id ? cleanId(handoff.id) : "");
    owned = {
      ownerId: id,
      sourceOwnerId: source !== id ? source : "",
      claimedAt: Date.now(),
      tracksMigratedAt: 0,
    };
    if (!owned.sourceOwnerId) owned.tracksMigratedAt = Date.now();
    if (!writeJson(CLOUD_MIGRATION_KEY, owned)) return null;
    if (owned.sourceOwnerId) {
      for (const base of LEGACY_KEYS) {
        try {
          const original = localStorage.getItem(key(base, owned.sourceOwnerId));
          const scoped = key(base, id);
          if (original !== null && localStorage.getItem(scoped) === null) {
            localStorage.setItem(scoped, original);
          }
        } catch { /* 保留來源與目標現有資料，下一次登入可再補齊缺失副本 */ }
      }
    }
    return owned;
  }

  function activate(ownerId, context = {}) {
    if (activeId !== cleanId(ownerId)) resetLibrary();
    activeId = cleanId(ownerId);
    if (activeId) {
      claimLegacy(activeId);
      if (context?.mode === "supabase") claimCloud(activeId, context.sourceId);
    }
    return activeId;
  }
  function read(base, fallback, ownerId = activeId) {
    const scoped = key(base, ownerId);
    return scoped ? readJson(scoped, fallback) : fallback;
  }
  function write(base, value, ownerId = activeId) {
    const scoped = key(base, ownerId);
    return scoped ? writeJson(scoped, value) : false;
  }
  function owns(track, ownerId = activeId) {
    const id = cleanId(ownerId);
    return Boolean(id && track && track.ownerId === id);
  }
  function withOwner(track, ownerId = activeId) {
    const id = cleanId(ownerId);
    if (!id) throw new Error("請先登入，再保存私人音樂資料");
    return { ...track, ownerId: id };
  }
  function trackMigrationOwner() {
    const owned = marker();
    return owned && !owned.tracksMigratedAt ? owned.ownerId : "";
  }
  function finishTrackMigration(ownerId) {
    const owned = marker();
    if (!owned || owned.ownerId !== cleanId(ownerId)) return;
    writeJson(MIGRATION_KEY, { ...owned, tracksMigratedAt: Date.now() });
  }
  function cloudTrackMigration() {
    const owned = cloudMarker();
    return owned && !owned.tracksMigratedAt && owned.sourceOwnerId ? owned : null;
  }
  function cloudTrackId(trackId, ownerId = activeId) {
    return `cloud:${encodeURIComponent(cleanId(ownerId))}:${String(trackId)}`;
  }
  function finishCloudTrackMigration(ownerId, idMap = {}) {
    const owned = cloudMarker();
    const id = cleanId(ownerId);
    if (!owned || owned.ownerId !== id) return;
    const audio = read("yw_audio_v1", {}, id);
    if (audio && idMap[audio.currentId]) {
      write("yw_audio_v1", { ...audio, currentId: idMap[audio.currentId] }, id);
    }
    for (const base of ["yw_music_history_v1", "yw_music_pending_recs"]) {
      const entries = read(base, [], id);
      if (Array.isArray(entries)) {
        write(base, entries.map(item => idMap[item?.id] ? { ...item, id: idMap[item.id] } : item), id);
      }
    }
    writeJson(CLOUD_MIGRATION_KEY, { ...owned, tracksMigratedAt: Date.now() });
  }

  // Keep version 1 readable by the previous release. Newly created stores
  // have an owner index. Existing stores can use it when present, otherwise
  // they perform a single filtered read, without a blocking schema upgrade.
  const STORE = "tracks", OWNER = "byOwner";
  let connection, revision = 0, reading = null;
  function resetLibrary() {
    revision++;
    reading = null;
  }
  function database() {
    if (connection) return connection;
    const task = new Promise((resolve, reject) => {
      const req = indexedDB.open("yw_music_db", 1);
      req.onupgradeneeded = () => {
        req.result.createObjectStore(STORE, {keyPath:"id"}).createIndex(OWNER,"ownerId");
      };
      req.onsuccess = () => {
        const db = req.result;
        const close = () => {
          if (connection === task) connection = null;
          db.close();
        };
        db.onversionchange = close;
        db.onclose = close;
        resolve(db);
      };
      req.onerror = () => reject(req.error);
    });
    task.catch(() => { if (connection === task) connection = null; });
    connection = task;
    return task;
  }

  function valid(stamp) {
    return !!activeId && stamp === revision && window.YWIdn?.isCurrent?.() !== false;
  }
  function cancelled() { return new DOMException("帳號已切換", "AbortError"); }
  async function transact(stamp, mode, run) {
    if (!valid(stamp)) throw cancelled();
    const db = await database();
    if (!valid(stamp)) throw cancelled();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      let result, reason;
      const finish = value => { result = value; };
      const fail = error => {
        reason = error;
        try { tx.abort(); } catch { reject(error); }
      };
      tx.oncomplete = () => valid(stamp) ? resolve(result) : reject(cancelled());
      tx.onabort = () => reject(reason || tx.error || cancelled());
      try { run(tx.objectStore(STORE), finish, fail); }
      catch (error) { fail(error); }
    });
  }

  // Some WebKit versions can leave a Blob read from IndexedDB inaccessible
  // for the rest of the page if its record is replaced using that same
  // backing file. A slice alone still aliases the original file. Detach
  // bytes only for records being rewritten, never the whole library.
  async function independentFile(blob,stamp) {
    const parts=[], step=1024*1024;
    for (let offset=0;offset<blob.size;offset+=step) {
      if (!valid(stamp)) throw cancelled();
      const bytes=await blob.slice(offset,offset+step).arrayBuffer();
      if (bytes.byteLength!==Math.min(step,blob.size-offset)) throw Error("讀取音檔中斷");
      parts.push(new Blob([bytes]));
    }
    return blob instanceof File
      ? new File(parts,blob.name,{type:blob.type,lastModified:blob.lastModified})
      : new Blob(parts,{type:blob.type});
  }

  function scan(stamp,user,all) {
    return transact(stamp,"readonly",(store,finish) => {
      const indexed=!all && store.indexNames.contains(OWNER);
      const req=indexed ? store.index(OWNER).getAll(user) : store.getAll();
      req.onsuccess=()=>finish(all ? req.result : req.result.filter(t=>owns(t,user)));
    });
  }
  function mediaMatches(a,b) {
    return a?.size===b?.size && a?.type===b?.type && a?.lastModified===b?.lastModified;
  }
  async function migrateTracks(stamp,user,legacy,cloud) {
    const rows=await scan(stamp,user,true);
    const existing=new Map(rows.map(t=>[t.id,t]));
    const ids=Object.create(null);
    let changed=false;
    // A claim and its copy commit together. On interruption keep the
    // migration pending. Already copied ids are verified and reused on retry.
    const batch=[];
    async function commit() {
      if (!batch.length) return;
      await transact(stamp,"readwrite",(store,finish,fail)=>{
        for (const {row,owner,copyId,blob} of batch) {
          const req=store.get(row.id);
          req.onsuccess=()=>{
            const current=req.result;
            if (!valid(stamp) || !current || current.ownerId!==row.ownerId ||
                current.createdAt!==row.createdAt || !mediaMatches(current.blob,row.blob))
              return fail(cancelled());
            try {
              if (blob) current.blob=blob;
              if (!current.ownerId) {
                current.ownerId=owner;
                store.put(current);
              }
              if (copyId) store.add({...current,id:copyId,ownerId:user,migratedFrom:{ownerId:owner,trackId:row.id}});
            } catch (error) { fail(error); }
          };
        }
        finish();
      });
      batch.length=0;
      changed=true;
    }
    for (const row of rows) {
      const owner=row.ownerId || legacy;
      if (!owner) continue;
      let copyId;
      if (cloud && owner===cloud.sourceOwnerId) {
        const id=cloudTrackId(row.id,user);
        const prior=existing.get(id);
        if (!prior) copyId=id;
        if (!prior || (owns(prior,user) && prior.migratedFrom?.trackId===row.id &&
            prior.migratedFrom?.ownerId===owner)) ids[row.id]=id;
      }
      if (row.ownerId && !copyId) continue;
      const blob=row.blob instanceof Blob ? await independentFile(row.blob,stamp) : null;
      batch.push({row,owner,copyId,blob});
      // One file at a time, or up to 64 metadata-only records.
      if (blob || batch.length>=64) await commit();
    }
    await commit();
    if (!valid(stamp)) throw cancelled();
    const result=changed ? await scan(stamp,user,false) : rows.filter(t=>owns(t,user));
    if (!valid(stamp)) throw cancelled();
    if (legacy) finishTrackMigration(legacy);
    if (cloud) finishCloudTrackMigration(user,ids);
    return result;
  }
  function readTracks() {
    if (!activeId) return Promise.resolve([]);
    if (reading) return reading;
    const stamp=revision, user=activeId;
    const copy=cloudTrackMigration();
    const cloud=copy?.ownerId===user ? copy : null;
    const source=trackMigrationOwner();
    const legacy=(source===user || source===cloud?.sourceOwnerId) ? source : "";
    const task=(legacy || cloud ? migrateTracks(stamp,user,legacy,cloud) : scan(stamp,user,false))
      .then(rows=>{ if (!valid(stamp)) throw cancelled(); return rows; })
      .finally(()=>{ if (task===reading) reading=null; });
    reading=task;
    return task;
  }

  // Check ownership and mutate in one transaction. A late delete or a
  // colliding id cannot modify a different account's recording.
  async function changeTrack(id, track) {
    const stamp = revision, user = activeId;
    if (!valid(stamp) || (track?.ownerId && !owns(track,user))) throw cancelled();
    const owned = track && withOwner(track,user);
    if (track?.ownerId && track.blob instanceof Blob) owned.blob=await independentFile(track.blob,stamp);
    reading = null;
    return transact(stamp,"readwrite",(store,finish,fail) => {
      const req = store.get(id);
      req.onsuccess = () => {
        if (!valid(stamp) || (req.result && !owns(req.result,user))) return fail(cancelled());
        if (track?.ownerId && (!req.result || req.result.createdAt!==track.createdAt ||
            !mediaMatches(req.result.blob,track.blob))) return fail(cancelled());
        try {
          if (owned) store.put(owned);
          else if (req.result) store.delete(id);
          finish(owned);
        } catch (error) { fail(error); }
      };
    });
  }
  const library = Object.freeze({
    read:readTracks, put:track=>changeTrack(track.id,track), remove:id=>changeTrack(id,null),
    get revision() { return revision; },
    valid
  });

  const initialSession = window.YowenID?.session();
  activate(initialSession?.id, initialSession);
  // 先於播放器與陪伴模組接收事件，確保它們讀到已完成歸屬設定的帳號資料。
  document.addEventListener("yowen:authenticated", event => activate(event.detail?.id, event.detail));
  document.addEventListener("yowen:logout", () => activate(""));
  window.YWMusicAccount = Object.freeze({
    get id() { return activeId; },
    library,
    key,
    activate,
    read,
    write,
    owns,
    withOwner,
    trackMigrationOwner,
    finishTrackMigration,
    cloudTrackMigration,
    cloudTrackId,
    finishCloudTrackMigration,
    migrationKey: MIGRATION_KEY,
    cloudMigrationKey: CLOUD_MIGRATION_KEY,
  });
})();
