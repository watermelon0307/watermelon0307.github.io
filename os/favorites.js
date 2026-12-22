/* 餘溫 WARMTH OS · 收藏夾（收藏聊天記錄）
 *
 * 把喜歡的對話存起來，之後在「收藏夾」慢慢看。資料存在這台裝置（localStorage）。
 *   WarmthFavorites.add({ text, from:'me'|'char', charId, charName, at, note, kind?, dur?, raw? })
 *     語音訊息：kind:'voice'、dur（秒）、raw（原文，含〔輕笑〕這類聲音標記，播放時交給 /api/tts）
 *   WarmthFavorites.list({ charId? }) → [最新在前]
 *   WarmthFavorites.remove(id) / setNote(id,note) / clear() / count()
 * 聊天層（長按訊息 → 收藏）接 add() 就能把那則收進來；檢視頁 Favorites.html 讀這個 store。
 */
(function (root) {
  'use strict';
  var KEY = 'warmth.favorites.v1';
  var MAX = 500;

  var mem = null;
  function store() {
    try { if (typeof localStorage !== 'undefined' && localStorage) return localStorage; } catch (e) { /* 略過 */ }
    if (!mem) mem = { _d: {}, getItem: function (k) { return this._d[k] == null ? null : this._d[k]; }, setItem: function (k, v) { this._d[k] = String(v); } };
    return mem;
  }
  function read() { try { var a = JSON.parse(store().getItem(KEY) || '[]'); return Array.isArray(a) ? a : []; } catch (e) { return []; } }
  function write(a) { try { store().setItem(KEY, JSON.stringify(a)); return true; } catch (e) { return false; } }
  function uid() { return 'f' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  function sameResource(x,y) {
    return x.kind === y.kind && x.resourceId === y.resourceId && x.bookId === y.bookId && x.conversationId === y.conversationId && x.originAt === y.originAt;
  }
  function archiveAction(ref, notify, ready) {
    const saved = read().some(x=>sameResource(x,ref));
    return {label:saved?'已加入珍藏':'加入珍藏', icon:'◇', disabled:saved?'已在資料館':'', run:async()=>{
      if (ready && !await ready()) return;
      const item = add(ref);
      notify(item?'已加入珍藏資料館':API.lastError || '已收藏', !!API.lastError);
    }};
  }
  function add(rec) {
    API.lastError = '';
    rec = rec || {};
    var item = {
      id: uid(),
      text: String(rec.text == null ? '' : rec.text).slice(0, 4000),
      from: rec.from === 'me' ? 'me' : 'char',
      charId: rec.charId != null ? String(rec.charId) : '',
      charName: String(rec.charName || '').slice(0, 60),
      at: rec.at ? +rec.at : Date.now(),
      savedAt: Date.now(),
      note: String(rec.note || '').slice(0, 300)
    };
    if (['character','worldEntry','moment','forum','scene','gift'].includes(rec.kind)) {
      if (!rec.resourceId || (rec.kind === 'worldEntry' && !rec.bookId)) return null;
      item.kind = rec.kind;
      item.resourceId = String(rec.resourceId);
      if (item.kind === 'moment') item.originAt = rec.originAt;
      if (item.kind === 'forum' || item.kind === 'moment') item.text = '貼文編號 '+item.resourceId;
      if (item.kind === 'scene') {
        item.conversationId = rec.conversationId;
        item.part = rec.part || 0;
        item.fictional = true;
      }
      if (item.kind === 'worldEntry') item.bookId = String(rec.bookId);
    }
    if (rec.kind === 'image' && rec.photoId) {
      item.kind = 'image';
      item.photoId = String(rec.photoId);
    }
    if (rec.messageId) item.messageId = String(rec.messageId);
    if (rec.kind === 'voice') {
      item.kind = 'voice';
      item.dur = Math.max(1, Math.min(600, Math.round(+rec.dur) || Math.ceil(Array.from(item.text).length / 4) || 1));
      if (rec.raw && String(rec.raw) !== item.text) item.raw = String(rec.raw).slice(0, 4000);
      if (/^\/uploads\/va_[\w.]+$/.test(String(rec.audio || ''))) item.audio = String(rec.audio);   // 自己錄的原聲（檔案跟著那則訊息）
    }
    if (!item.text.trim()) return null;   // 純空白不收
    var a = read();
    if (a.some(x => {
      if (item.resourceId || x.resourceId) return sameResource(x,item);
      if (item.photoId || x.photoId) return item.photoId === x.photoId;
      if (item.messageId && x.messageId) return item.messageId === x.messageId;
      return x.text === item.text && x.charId === item.charId && x.at === item.at;
    })) return null;
    if (a.length >= MAX) { API.lastError = '收藏已滿 500 筆，請先整理'; return null; }
    a.unshift(item);
    if (!write(a)) { API.lastError = '無法儲存收藏，請檢查裝置空間'; return null; }
    try { document.dispatchEvent(new CustomEvent('warmth:favorites', { detail: { action: 'add', id: item.id } })); } catch (e) { /* 略過 */ }
    return item;
  }
  function list(opts) {
    opts = opts || {}; var a = read();
    if (opts.charId != null) a = a.filter(function (x) { return x.charId === String(opts.charId); });
    return a;
  }
  function remove(id) {
    var a = read().filter(function (x) { return x.id !== id; }); write(a);
    try { document.dispatchEvent(new CustomEvent('warmth:favorites', { detail: { action: 'remove', id: id } })); } catch (e) { /* 略過 */ }
    return a;
  }
  function setNote(id, note) {
    var a = read(); a.forEach(function (x) { if (x.id === id) x.note = String(note || '').slice(0, 300); }); write(a); return a;
  }
  // 只處理仍與畫面相符的項目，避免跨視窗更新後誤刪或匯出。
  function batch(selection, action, folder) {
    if (!Array.isArray(selection) || !selection.length) return null;
    const expected = new Map(selection.map(x=>[x.id,JSON.stringify(x)]));
    const rows = read(), selected = rows.filter(x=>expected.has(x.id));
    if (selected.length !== selection.length || new Set(selected.map(x=>x.id)).size !== selection.length ||
        selected.some(x=>expected.get(x.id)!==JSON.stringify(x))) return null;
    if (action === 'export') {
      const fields = ['id','messageId','sourceDeleted','onDelete','photoId','resourceId','bookId','originAt','conversationId','part','fictional','kind','text','from','charId','charName','at','savedAt','note','folder','tags','date','dur','raw'];
      return {format:'warmth-archive-1', exportedAt:Date.now(), items:selected.map(x=>
        Object.fromEntries(fields.filter(k=>Object.hasOwn(x,k)).map(k=>[k,x[k]])))};
    }
    if (action === 'remove') return write(rows.filter(x=>!expected.has(x.id)));
    if (action !== 'move' || typeof folder !== 'string' || folder.trim().length>60) return null;
    for (const row of selected) row.folder = folder.trim();
    return write(rows);
  }
  function syncRemoved(ids, deleted) {
    const candidates = ids && new Set(ids);
    if (candidates && !candidates.size) return;
    const rows=read(), checked=new Map();
    const next=rows.filter(item=>{
      const id=item.messageId;
      if (!id || item.sourceDeleted || (candidates && !candidates.has(id))) return true;
      if (!checked.has(id)) checked.set(id,deleted(id));
      if (!checked.get(id)) return true;
      if (item.onDelete==='remove') return false;
      item.sourceDeleted=true;
      return true;
    });
    if ([...checked.values()].some(Boolean) && !write(next)) throw Error('珍藏同步失敗');
  }
  // 訊息搬到別的話題頻道：記著原對話的收藏改記新的那一條，之後照樣跳得過去
  function followMoved(ids, to) {
    const rows=read(), stale=rows.filter(item=>item.conversationId && item.conversationId!==to && ids.has(item.messageId));
    if (!stale.length) return;
    stale.forEach(item=>{item.conversationId=to;});
    write(rows);
  }
  function watchMessages(ctx, warn) {
    // 切換回覆版本也會發送 messages_removed，只有資料庫已標記刪除才處理。
    const sync=(ids,purged=false)=>{
      try {
        syncRemoved(ids,id=>{
          const row=ctx.db.get('SELECT deleted_at FROM messages WHERE id = ?',id);
          return row ? row.deleted_at!=null : purged;
        });
      } catch { warn('珍藏未能同步，請檢查儲存空間後重新載入。'); }
    };
    ctx.bus.subscribe(event=>{
      if (event.type==='messages_removed' && Array.isArray(event.ids)) sync(event.ids,event.purged===true);
      if (event.type==='messages_moved' && Array.isArray(event.ids)) followMoved(new Set(event.ids),event.to);
    });
    sync(null);
  }
  function organize(id, fields) {
    var rows = read(), item = rows.find(x => x.id === id);
    if (!item) return false;
    if (item.messageId && !item.sourceDeleted && ['remove','keep'].includes(fields.onDelete)) item.onDelete=fields.onDelete;
    item.folder = String(fields.folder || '').trim().slice(0,60);
    item.tags = [...new Set(String(fields.tags || '').split(/[,，、]/).map(x => x.trim()).filter(Boolean))];
    item.note = String(fields.note || '').trim().slice(0,300);
    item.date = fields.date || '';
    if (item.date && (!/^\d{4}-\d{2}-\d{2}$/.test(item.date) || !Number.isFinite(Date.parse(item.date)) ||
      new Date(item.date).toISOString().slice(0,10) !== item.date)) return false;
    return write(rows);
  }
  function clear() { write([]); try { document.dispatchEvent(new CustomEvent('warmth:favorites', { detail: { action: 'clear' } })); } catch (e) { /* 略過 */ } return []; }
  function count() { return read().length; }

  var API = { watchMessages: watchMessages, archiveAction: archiveAction, batch: batch, organize: organize, add: add, list: list, remove: remove, setNote: setNote, clear: clear, count: count, KEY: KEY };
  root.WarmthFavorites = API;
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
})(typeof window !== 'undefined' ? window : (typeof globalThis !== 'undefined' ? globalThis : this));
