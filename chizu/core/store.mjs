// 芝芝的資料核心：所有物件先在記憶體裡改、立刻更新畫面，再批次寫進 IndexedDB。
// - 在元件裡讀 store.get(id)／store.all(kind)，資料一變元件就會自己更新。
// - 改資料只走 create／update／remove；包在 store.tx('說明', fn) 裡就是一步可以復原的操作。
// - 物件一律不可變：改動會換成新的物件，拿到的物件請不要直接改。
import { signal, untracked, batch } from './lib.mjs';
import { db, isTemporary } from './db.mjs';
import { newId, shortId } from './id.mjs';
import { nowISO } from './time.mjs';

const map = new Map(), objSig = new Map(), kindSig = new Map(), kindCache = new Map(), listeners = new Set();
const idx = { out: new Map(), in: new Map() };                                     // 具名關聯的反向索引
const osig = (id) => { let s = objSig.get(id); if (!s) objSig.set(id, s = signal(0)); return s; };
const ksig = (k) => { let s = kindSig.get(k); if (!s) kindSig.set(k, s = signal(0)); return s; };
// 尚未有人讀取的紀錄沒有訂閱者，匯入時不必先為每一筆建立 signal。
const notify = s => { if (s) s.value = s.peek() + 1; };
const defaults = new Map();                                                        // kind → 建立時的預設欄位（defineKind 登記）

export const saveState = signal('saved');                                          // saved | saving | error
export const loaded = signal(false);
export const undoSig = signal(0);

// ---------- 寫入排程 ----------
const dirty = new Set(), gone = new Set();
let timer = 0, chan = null, flushing = null;
const me = shortId(8);
function schedule() { if (saveState.peek() !== 'saving') saveState.value = 'saving'; if (!timer) timer = setTimeout(flush, 160); }
export async function flush() {
  clearTimeout(timer); timer = 0;
  if (flushing) { await flushing; if (!dirty.size && !gone.size) return; }
  if (!dirty.size && !gone.size) { saveState.value = 'saved'; return; }
  const ids = [...dirty], dels = [...gone]; dirty.clear(); gone.clear();
  flushing = db.write('objects', ids.map((i) => map.get(i)).filter(Boolean), dels).then(() => {
    saveState.value = dirty.size || gone.size ? 'saving' : 'saved';
    chan?.postMessage({ from: me, ids, dels });
  }, (e) => {
    ids.forEach((i) => dirty.add(i)); dels.forEach((i) => gone.add(i));             // 沒寫進去的留著，之後再試
    saveState.value = 'error'; emit({ type: 'save-error', error: e });
    timer = setTimeout(flush, 8000);
  }).finally(() => { flushing = null; });
  await flushing;
}

// ---------- 讀 ----------
function touchLinks(before, after) {
  const drop = (o) => { for (const l of o?.links || []) idx.in.get(l.to)?.delete(o.id); };
  const add = (o) => { for (const l of o?.links || []) { let s = idx.in.get(l.to); if (!s) idx.in.set(l.to, s = new Set()); s.add(o.id); } };
  if (before?.links !== after?.links || !after) { drop(before); if (after) add(after); for (const l of [...(before?.links || []), ...(after?.links || [])]) notify(objSig.get(l.to)); }
}
// 首頁同時顯示多種小工具。每個類型只讀自己的成員，改一筆待辦時不再掃過整個帳本。
const members = new Map(), reorder = new Set(), samples = new Set(), samplePresent = signal(false);
function orderedIds(kind) {
  const ids = members.get(kind);
  // 舊備份換類型時，依 map 原始插入順序排列。同批換一萬筆也只整理一次。
  if (reorder.delete(kind) && ids) {
    ids.clear();
    for (const row of map.values()) if (row.kind === kind) ids.add(row.id);
  }
  return ids || [];
}
function indexRow(id, prev, next) {
  if (prev?.kind !== next?.kind) {
    if (prev) {
      const old = members.get(prev.kind);
      old?.delete(id);
      if (!old?.size) members.delete(prev.kind);
      kindCache.delete(prev.kind);
      notify(kindSig.get(prev.kind));
    }
    if (next) {
      let ids = members.get(next.kind);
      if (!ids) members.set(next.kind, ids = new Set());
      if (prev && ids.size) reorder.add(next.kind);
      ids.add(id);
    }
  }
  if (prev?.sample || next?.sample) {
    if (next?.sample && !next.deletedAt) samples.add(id);
    else samples.delete(id);
    samplePresent.value = samples.size > 0;
  }
}

// 上鎖時讓已讀取的舊內容失效。復原、同步、跨分頁與匯入同樣會經過 put。
// 單純編輯文字、儲存草稿和新增項目不影響進行中的對話。
export const accessRevision = signal(0);
function restricted(prev,next) {
  if (!prev) return false;
  if (!next || next.deletedAt) return !prev.deletedAt;
  if (next.kind !== prev.kind) return true;
  // 移至另一個專案、母待辦或日曆後，原有項目可能繼承不同的讀取限制。
  if (next.kind === 'task' && (next.parentId !== prev.parentId || next.projectId !== prev.projectId)) return true;
  if (next.kind === 'event' && next.calendarId !== prev.calendarId) return true;
  if (next.kind === 'record' && next.collectionId !== prev.collectionId) return true;
  if (next.kind === 'collection' && next.appId !== prev.appId) return true;
  if (next.kind === 'card' && next.deckId !== prev.deckId) return true;
  if (next.locked && !prev.locked || next.secret && !prev.secret) return true;
  if (next.kind === 'calendar' && next.hidden && !prev.hidden) return true;
  if (next.kind === 'capp' && next.toolMode !== prev.toolMode && !['read','write'].includes(next.toolMode)) return true;
  if (next.kind === 'deck' && next.archived && !prev.archived) return true;
  if (next.kind === 'persona' && (next.scope !== prev.scope || next.tools !== prev.tools || next.refs !== prev.refs)) return true;
  return false;
}

function put(id, next) {
  const prev = map.get(id);
  if (restricted(prev,next)) notify(accessRevision);
  if (next) { map.set(id, next); dirty.add(id); gone.delete(id); } else { map.delete(id); dirty.delete(id); gone.add(id); }
  indexRow(id, prev, next);
  touchLinks(prev, next);
  if (next) { kindCache.delete(next.kind); notify(kindSig.get(next.kind)); }
  notify(objSig.get(id)); notify(kindSig.get('*'));
}
const alive = (o) => !o.deletedAt;

// ---------- 交易與復原 ----------
let cur = null, steps = 0;
const undoStack = [], redoStack = [], extra = new Map();
const LIMIT = 200;
function record(id) { if (cur && !cur.before.has(id)) cur.before.set(id, map.get(id) || null); }
function changedFields(a, b) { const out = []; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) if (a?.[k] !== b?.[k] && k !== 'version' && k !== 'updatedAt') out.push(k); return out; }
function emit(e) { for (const f of [...listeners]) { try { f(e); } catch (err) { console.error(err); } } }

function tx(label, fn, opts = {}) {
  if (cur) return fn();                                                            // 巢狀交易併進外層
  const t = cur = { label, before: new Map(), opts };
  let out, err;
  try { batch(() => { out = fn(); }); } catch (e) { err = e; }
  cur = null;
  if (err) { batch(() => { for (const [id, b] of t.before) put(id, b); }); schedule(); throw err; }   // 半途出錯就整筆退回
  if (!t.before.size) return out;
  schedule();
  const changes = [...t.before].map(([id, before]) => ({ id, before, after: map.get(id) || null })).filter((c) => c.before !== c.after);
  if (!changes.length) return out;
  const entry = { id: shortId(8), label, source: opts.source || 'user', at: nowISO(), changes };
  if (opts.undo !== false) {
    const top = undoStack[undoStack.length - 1];
    if (opts.merge && top?.merge === opts.merge && Date.now() - top.t < 1600) {     // 連續打字、拖拉滑桿：併成同一步
      for (const c of changes) { const h = top.changes.find((x) => x.id === c.id); if (h) h.after = c.after; else top.changes.push(c); }
      top.t = Date.now();
    } else { undoStack.push({ ...entry, n: ++steps, merge: opts.merge, t: Date.now() }); if (undoStack.length > LIMIT) undoStack.shift(); }
    redoStack.length = 0; undoSig.value++;
  }
  emit({ type: 'change', ...entry });
  tx.last = entry.id;
  return out;
}
// 只還原這一步動過的欄位；後來又改過的欄位不碰
function revert(entry, dir) {
  const inverse = [];
  batch(() => {
    for (const c of entry.changes) {
      const from = dir === 'undo' ? c.after : c.before, to = dir === 'undo' ? c.before : c.after, now = map.get(c.id) || null;
      if (!to) { if (now) put(c.id, null); }
      else if (!now || !from) put(c.id, { ...to, version: (now?.version || to.version) + 1, updatedAt: nowISO() });
      else { const n = { ...now }; for (const k of changedFields(from, to)) if (now[k] === from[k] || JSON.stringify(now[k]) === JSON.stringify(from[k])) { if (to[k] === undefined) delete n[k]; else n[k] = to[k]; } n.version = now.version + 1; n.updatedAt = nowISO(); put(c.id, n); }
      inverse.push({ id: c.id, before: now, after: map.get(c.id) || null });
    }
  });
  schedule(); emit({ type: 'change', label: (dir === 'undo' ? '復原：' : '重做：') + entry.label, source: 'undo', at: nowISO(), changes: inverse });
}

function joinSteps(label, part) {
  if (!part.length) return null;
  for (const e of part) undoStack.splice(undoStack.indexOf(e), 1);
  const changes = new Map();
  for (const e of part) for (const c of e.changes) {
    const previous = changes.get(c.id);
    if (previous) previous.after = c.after;
    else changes.set(c.id, { ...c });
  }
  const end = part[part.length - 1];
  undoStack.push({ id: end.id, label: label || end.label, source: end.source, at: end.at,
    changes: [...changes.values()].filter(c => c.before !== c.after), n: ++steps, t: Date.now() });
  undoSig.value++;
  tx.last = end.id;
  return end.id;
}

export const store = {
  tx,
  get lastTx() { return tx.last; },
  get(id) { if (!id) return null; osig(id).value; return map.get(id) || null; },
  peek: (id) => map.get(id) || null,
  has: (id) => map.has(id),
  // 某一種物件的全部（不含垃圾桶）。opts.trash 只看垃圾桶；opts.archived=false 不含封存
  all(kind, { trash = false, archived = true } = {}) {
    ksig(kind).value;
    let c = kindCache.get(kind);
    if (!c) {
      c = { live: [], active: [], dead: [] };
      for (const id of orderedIds(kind)) {
        const o = map.get(id);
        if (o.deletedAt) c.dead.push(o);
        else {
          c.live.push(o);
          if (!o.archived) c.active.push(o);
        }
      }
      kindCache.set(kind, c);
    }
    return trash ? c.dead : archived ? c.live : c.active;
  },
  where(kind, fn, opts) { return store.all(kind, opts).filter(fn); },
  everything({ trash = false } = {}) { ksig('*').value; return [...map.values()].filter((o) => (trash ? o.deletedAt : alive(o))); },
  count(kind) { return store.all(kind).length; },
  hasSamples() { return samplePresent.value; },

  create(kind, data = {}, opts = {}) {
    return tx(opts.label || '新增', () => {
      const id = data.id || newId(kind), t = nowISO();
      const base = { id, kind, title: '', icon: null, color: null, cover: null, tags: [], spaceId: store.placeOf?.(kind, data) || null, folderId: null, links: [], props: {}, pinned: false, archived: false, locked: false, visibility: 'private', createdAt: t, updatedAt: t, deletedAt: null, version: 1, syncStatus: 'local', source: 'chizu' };
      const def = defaults.get(kind), o = { ...base, ...(typeof def === 'function' ? def(data) : def), ...data, id, kind };
      record(id); put(id, o); return o;
    }, opts);
  },
  // patch：要改的欄位，或 (草稿) => void 直接改草稿（適合改深層內容）
  update(id, patch, opts = {}) {
    const old = map.get(id); if (!old) return null;
    let next;
    if (typeof patch === 'function') { next = structuredClone(old); const r = patch(next); if (r && typeof r === 'object') next = r; }
    else { if (!Object.keys(patch).some((k) => patch[k] !== old[k])) return old; next = { ...old, ...patch }; }
    next.id = id; next.kind = old.kind; next.version = (old.version || 1) + 1; if (!opts.keepTime) next.updatedAt = nowISO(); if (next.syncStatus === 'synced') next.syncStatus = 'local';
    return tx(opts.label || '修改', () => { record(id); put(id, next); return next; }, opts);
  },
  updateMany(ids, patch, opts = {}) { return tx(opts.label || `修改 ${ids.length} 項`, () => ids.map((i) => store.update(i, patch)), opts); },
  setProp(id, key, value, opts) { const o = map.get(id); return o && store.update(id, { props: { ...o.props, [key]: value } }, opts); },
  remove(ids, opts = {}) { const list = [].concat(ids).filter((i) => map.has(i)), t = nowISO(), name = list.length === 1 && map.get(list[0]).title; return tx(opts.label || (list.length > 1 ? `刪除 ${list.length} 項` : name ? `刪除「${name.slice(0, 24)}」` : '刪除'), () => { list.forEach((i) => store.update(i, { deletedAt: t })); return list.length; }, opts); },
  restore(ids, opts = {}) { const list = [].concat(ids).filter((i) => map.has(i)); return tx(opts.label || '從垃圾桶放回', () => { list.forEach((i) => store.update(i, { deletedAt: null })); return list.length; }, opts); },
  // 永久刪除：只在垃圾桶裡、使用者確認後才呼叫；不能復原
  async destroy(ids) {
    const list = [].concat(ids).filter((i) => map.has(i));
    batch(() => list.forEach((i) => put(i, null)));
    for (const s of [undoStack, redoStack]) for (const e of s) e.changes = e.changes.filter((c) => !list.includes(c.id));
    undoSig.value++; await flush();
    for (const i of list) { const v = await db.versionsOf(i); if (v.length) await db.delVersions(v.map((x) => x.key)); }
    emit({ type: 'destroy', ids: list }); return list.length;
  },

  // 忘掉這個物件以前的樣子：復原步驟和快照都清掉（筆記上鎖後，不能從「復原」又看到內容）
  async forget(id) {
    for (const s of [undoStack, redoStack]) { for (const e of s) e.changes = e.changes.filter((c) => c.id !== id); for (let i = s.length - 1; i >= 0; i--) if (!s[i].changes.length) s.splice(i, 1); }
    undoSig.value++; const v = await db.versionsOf(id); if (v.length) await db.delVersions(v.map((x) => x.key));
  },

  // ---- 關聯 ----
  link(a, b, rel = '相關', opts = {}) { const o = map.get(a); if (!o || a === b || !map.has(b)) return null; if (o.links?.some((l) => l.to === b && l.rel === rel)) return o; return store.update(a, { links: [...(o.links || []), { to: b, rel }] }, { label: '建立關聯', ...opts }); },
  unlink(a, b, rel, opts = {}) { return tx('移除關聯', () => { for (const [x, y] of [[a, b], [b, a]]) { const o = map.get(x); if (o?.links?.some((l) => l.to === y && (!rel || l.rel === rel))) store.update(x, { links: o.links.filter((l) => !(l.to === y && (!rel || l.rel === rel))) }); } }, opts); },
  // 出去和進來的關聯合在一起：[{ id, rel, dir:'out'|'in' }]
  linksOf(id) {
    osig(id).value; const o = map.get(id); if (!o) return [];
    const out = (o.links || []).filter((l) => map.has(l.to) && alive(map.get(l.to))).map((l) => ({ id: l.to, rel: l.rel, dir: 'out' }));
    const seen = new Set(out.map((l) => l.id + l.rel));
    for (const from of idx.in.get(id) || []) { const s = map.get(from); if (!s || !alive(s)) continue; for (const l of s.links || []) if (l.to === id && !seen.has(from + l.rel)) { seen.add(from + l.rel); out.push({ id: from, rel: l.rel, dir: 'in' }); } }
    return out;
  },
  linked(id, kind) { return store.linksOf(id).map((l) => store.get(l.id)).filter((o) => o && (!kind || o.kind === kind)); },

  // ---- 復原 ----
  undo() { const e = undoStack.pop(); if (!e) return null; revert(e, 'undo'); redoStack.push(e); undoSig.value++; return e.label; },
  redo() { const e = redoStack.pop(); if (!e) return null; revert(e, 'redo'); undoStack.push(e); undoSig.value++; return e.label; },
  // 好幾步（中間可以等待）併成一步：整理一整疊、跑完一個自動化，按一次復原就全部回去。回傳 { out, undoId }
  // 快速建立會等待不同工具。只有確定是這批連續寫入的紀錄才合併，不能帶走同時在另一欄做的修改。
  joinRecent(label, ids) {
    if (ids.length < 2 || ids.length > undoStack.length) return null;
    const part = undoStack.slice(-ids.length);
    return part.every((e, i) => e.id === ids[i]) ? joinSteps(label, part) : null;
  },
  async gather(label, fn) {
    const from = steps, done = () => joinSteps(label, undoStack.filter(e => e.n > from));
    let out; try { out = await fn(); } catch (e) { done(); throw e; } return { out, undoId: done() };
  },
  // 指定某一步復原（提示訊息上的「復原」、AI 操作紀錄用），不影響其他步
  undoStep(id, { redo = true } = {}) {
    const x = extra.get(id);
    if (x) { extra.delete(id); undoSig.value++; x.run(); return x.label; }
    const i = undoStack.findIndex(e => e.id === id);
    if (i < 0) return null;
    const [e] = undoStack.splice(i, 1);
    revert(e, 'undo');
    // 失敗時回滾整批的中間步驟，不能讓「重做」把半份結果再加回來。
    if (redo) redoStack.push(e);
    undoSig.value++;
    return e.label;
  },
  // 不是物件的改動（例如切換外觀）也能復原：登記一個復原的函式，回傳的 id 和一般步驟一樣交給 undoStep。不排進 ⌘Z，免得人在寫筆記時按復原，換掉的卻是外觀
  addUndo(label, run) { const id = 'x' + shortId(); extra.set(id, { label, run }); if (extra.size > 60) extra.delete(extra.keys().next().value); return id; },
  canStep(id) { undoSig.value; return extra.has(id) || undoStack.some((e) => e.id === id); },
  canUndo() { undoSig.value; return undoStack.length > 0; },
  canRedo() { undoSig.value; return redoStack.length > 0; },
  history() { undoSig.value; return undoStack.slice().reverse().map(({ id, label, source, at, changes }) => ({ id, label, source, at, count: changes.length })); },

  // ---- 其他 ----
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  setDefaults(kind, d) { defaults.set(kind, d); },
  flush, isTemporary,
  // 匯入備份用：原樣放進來（保留 id、時間、版本）
  importRaw(objects, { overwrite = false } = {}) { let n = 0; batch(() => { for (const o of objects) { if (!o?.id || !o.kind) continue; const old = map.get(o.id); if (old && !overwrite && (old.version || 0) >= (o.version || 0)) continue; put(o.id, o); n++; } }); schedule(); emit({ type: 'import', count: n }); return n; }
};

// ---------- 開機 ----------
export const ready = (async () => {
  const list = await db.all('objects');
  untracked(() => batch(() => {
    for (const o of list) {
      const prev = map.get(o.id);
      map.set(o.id, o);
      indexRow(o.id, prev, o);
      touchLinks(prev, o);
      notify(objSig.get(o.id));
    }
    // 開機畫面可能在資料讀回前就看過某一類空清單。
    kindCache.clear();
    for (const k of members.keys()) notify(kindSig.get(k));
    notify(kindSig.get('*'));
  }));
  loaded.value = true;
  try {
    let key = await db.kvGet('channel'); if (!key) { key = shortId(12); await db.kvSet('channel', key); }
    chan = new BroadcastChannel('chizu:' + key);                                    // 頻道名跟著資料庫走，不同帳號不會互相收到
    chan.onmessage = async ({ data }) => {
      if (!data || data.from === me) return;
      const rows = await db.getMany('objects', data.ids);
      batch(() => {
        rows.forEach((o) => { if (!o) return; const mine = map.get(o.id); if (dirty.has(o.id) && (mine?.version || 0) > o.version) return; put(o.id, o); dirty.delete(o.id); });
        (data.dels || []).forEach((id) => { if (map.has(id)) { put(id, null); gone.delete(id); } });
      });
      emit({ type: 'remote', ids: data.ids });
    };
  } catch { /* 舊瀏覽器沒有 BroadcastChannel：單分頁照常使用 */ }
  return store;
})();
if (typeof addEventListener === 'function') { addEventListener('pagehide', () => { flush(); }); addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); }
