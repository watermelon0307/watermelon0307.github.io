/* 備忘錄的本機合併。只比較上一份已讀版本、本頁修改和儲存區最新版，不讀取其他身分的資料。
 * 兩個地方改到同一則時先停下來。使用者可明確選擇將一般筆記的修改另存成副本。
 */
(function () {
  'use strict';
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const conflict = Symbol('conflict');

  function byId(book) {
    if (book?.v !== 2 || !Array.isArray(book.notes)) return null;
    if (['tpls', 'privateTpls', 'folders', 'tags'].some(k => book[k] != null && !Array.isArray(book[k]))) return null;
    if (book.vers != null && (typeof book.vers !== 'object' || Array.isArray(book.vers) ||
        Object.values(book.vers).some(v => !Array.isArray(v)))) return null;
    if (book.purgedIds != null && (!Array.isArray(book.purgedIds) || book.purgedIds.length > 2048 ||
        book.purgedIds.some(id => typeof id !== 'string' || !/^[A-Za-z0-9_-]{1,96}$/.test(id)))) return null;
    const index = new Map();
    for (const n of book.notes) {
      if (!n || typeof n.id !== 'string' || !n.id || !Array.isArray(n.blocks) || index.has(n.id) ||
          n.blocks.some(b => !b || typeof b.t !== 'string') || (n.title != null && typeof n.title !== 'string')) return null;
      index.set(n.id, n);
    }
    return index;
  }

  function choose(base, here, there) {
    if (same(here, there) || same(base, there)) return here;
    if (same(base, here)) return there;
    return conflict;
  }

  function fields(base, here, there, skip = new Set()) {
    const keys = new Set([...Object.keys(base), ...Object.keys(here), ...Object.keys(there)]);
    const entries = [];
    for (const k of keys) {
      if (skip.has(k)) continue;
      const get = obj => Object.prototype.hasOwnProperty.call(obj, k) ? obj[k] : undefined;
      const value = choose(get(base), get(here), get(there));
      if (value === conflict) return conflict;
      if (value !== undefined) entries.push([k, value]);
    }
    return Object.fromEntries(entries);
  }

  function merge(base, here, there, keepBoth = false) {
    const first = byId(base), local = byId(here), disk = byId(there);
    if (!first || !local || !disk) return { issue: 'format' };
    if (base.pass !== there.pass && !same(here, base)) return { issue: 'changed' };
    const next = fields(base, here, there, new Set(['notes', 'vers']));
    if (next === conflict) return { issue: 'changed' };

    const rows = [], pending = [];
    // 外部新增的筆記排在前面。本頁原有順序保留，包括手動排序所用的 order。
    const ids = new Set([...disk.keys()].filter(id => !first.has(id)).concat([...local.keys()], [...first.keys()]));
    for (const id of ids) {
      const original = first.get(id), left = local.get(id), right = disk.get(id);
      const row = choose(original, left, right);
      if (row === conflict) {
        // 不複製私密、已刪除或被移除的項目，也不以舊的權限覆寫新權限。
        if (!original || [original,left,right].some(n => !n || n.lock || n.del)) return { issue: 'changed' };
        pending.push(left);
        rows.push(right);
      } else if (row) rows.push(row);
    }
    if (base.vers || here.vers || there.vers) {
      const localVersions = { ...here.vers };
      for (const n of pending) localVersions[n.id] = there.vers?.[n.id];
      next.vers = fields(base.vers || {}, localVersions, there.vers || {});
      if (next.vers === conflict) return { issue: 'changed' };
      // 永久刪除後，另一頁剛建立的自動快照也不能把內容寫回來。
      const kept = new Set(rows.map(n => n.id));
      for (const id of first.keys()) if (!kept.has(id)) delete next.vers[id];
    }
    if (pending.length && !keepBoth) return { issue: 'both' };
    const copies = new Map();
    for (const n of pending) {
      const id = 'n' + (crypto.randomUUID?.() || crypto.getRandomValues(new Uint32Array(4)).join('-'));
      if (ids.has(id)) return { issue: 'changed' };
      ids.add(id); copies.set(n.id, id);
      const now = Date.now();
      rows.unshift({ ...n, id, title: (n.title || '未命名') + '（本機副本）', at: now, made: now,
        share: {}, cmts: [], sugs: [], remind: 0, pin: false });
    }
    next.notes = rows;
    return { db: next, copies };
  }
  // Only consider image keys referenced by a row being removed or one of
  // its snapshots. Never enumerate storage or scan image contents.
  function references(rows, versions, history, keys) {
    function visit(row) {
      if (!Array.isArray(row?.blocks)) return false;
      for (const b of row.blocks) {
        if (!b || typeof b !== 'object') return false;
        if (typeof b.src === 'string' && b.src.startsWith('img:')) {
          const key = b.src.slice(4);
          if (!/^[A-Za-z0-9_-]{1,128}$/.test(key)) return false;
          keys.add(key);
        }
      }
      return true;
    }
    try {
      for (const row of rows) if (!visit(row)) return false;
      for (const list of versions) {
        for (const v of list) if (!visit(JSON.parse(v.s))) return false;
      }
      for (const h of history) {
        for (const s of [...h.p, ...h.f]) if (!visit(JSON.parse(s))) return false;
      }
    } catch { return false; }
    return true;
  }

  // Construct a new book without changing the editor. The caller must commit
  // it before removing any photos and check the fully merged book again.
  function prune(book, remove, history = {}) {
    const removed = book.notes.filter(n => n.del && remove(n));
    if (!removed.length) return { db: book };
    const ids = new Set(removed.map(n => n.id));
    const db = { ...book, notes: book.notes.filter(n => !ids.has(n.id)) };
    // A previous cloud version may still have a plain copy after expiry.
    // Keep only the most recent identifiers, never text, timestamps or photos.
    // This field is staged with the same write as the purge.
    const recent = new Set(Array.isArray(book.purgedIds) ? book.purgedIds : []);
    for (const id of ids) {
      if (/^[A-Za-z0-9_-]{1,96}$/.test(id)) { recent.delete(id); recent.add(id); }
    }
    db.purgedIds = [...recent].slice(-2048);
    const versions = [], undo = [], keys = new Set();
    if (book.vers) db.vers = { ...book.vers };
    for (const id of ids) {
      if (db.vers && Object.hasOwn(db.vers, id)) {
        versions.push(db.vers[id]);
        delete db.vers[id];
      }
      if (history && Object.hasOwn(history, id)) undo.push(history[id]);
    }
    return { db, keys, complete: references(removed, versions, undo, keys) };
  }

  function pruneTemplate(book, template, collection) {
    const db = { ...book, [collection]: book[collection].filter(t => t !== template) };
    const keys = new Set();
    return { db, keys, complete: references([template], [], [], keys) };
  }

  function unusedImages(book, keys, history = {}) {
    const used = new Set();
    if (!references([...book.notes, ...(book.tpls || []), ...(book.privateTpls || [])], Object.values(book.vers || {}),
        Object.entries(history || {}).filter(([id]) => book.notes.some(n => n.id === id)).map(([, h]) => h), used)) {
      return null; // Unknown reference format. Keep the bytes.
    }
    return [...keys].filter(key => /^[A-Za-z0-9_-]{1,128}$/.test(key) && !used.has(key));
  }

  window.WarmthNoteMerge = Object.freeze({ merge, valid: book => !!byId(book), prune, pruneTemplate, unusedImages });
})();
