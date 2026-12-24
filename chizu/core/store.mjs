// 芝芝的資料核心：所有物件先在記憶體裡改、立刻更新畫面，再批次寫進 IndexedDB。
// - 在元件裡讀 store.get(id)／store.all(kind)，資料一變元件就會自己更新。
// - 改資料只走 create／update／remove；包在 store.tx('說明', fn) 裡就是一步可以復原的操作。
// - 物件一律不可變：改動會換成新的物件，拿到的物件請不要直接改。
import { signal, untracked, batch } from './lib.mjs';
import { db, isTemporary } from './db.mjs';
import { newId, shortId } from './id.mjs';
import { nowISO } from './time.mjs';
import { mend } from './mend.mjs';

const map = new Map(), objSig = new Map(), kindSig = new Map(), kindCache = new Map(), listeners = new Set();
const idx = { out: new Map(), in: new Map() };                                     // 具名關聯的反向索引
const osig = (id) => { let s = objSig.get(id); if (!s) objSig.set(id, s = signal(0)); return s; };
const ksig = (k) => { let s = kindSig.get(k); if (!s) kindSig.set(k, s = signal(0)); return s; };
const defOf = (kind) => { const d = defaults.get(kind); if (typeof d !== 'function') return d; try { return d({}); } catch { return null; } };
const defaults = new Map();                                                        // kind → 建立時的預設欄位（defineKind 登記）

export const saveState = signal('saved');                                          // saved | saving | error
export const loaded = signal(false);
export const undoSig = signal(0);

// ---------- 寫入排程 ----------
const dirty = new Set(), gone = new Set();
let timer = 0, chan = null, flushing = null;
const me = shortId(8);
function schedule() { if (saveState.peek() !== 'saving') saveState.value = 'saving'; if (!timer) timer = setTimeout(flush, 160); }
// 回來時代表「呼叫當下還沒寫的，都試著寫過了」：寫成（或本來就沒東西要寫）回 true，寫不進去回 false。
// 不丟錯：pagehide 那種沒有人等的呼叫會變成沒人接的錯誤。要確定存好才往下做的地方，看回傳值
export async function flush() {
  clearTimeout(timer); timer = 0;
  // 有人正在寫就等到沒有人在寫。只等一次不夠：一起等的人裡先醒的會拿走剩下的開始寫下一批，後醒的看到「沒東西要寫」就回去了，其實那一批還在路上
  while (flushing) await flushing;
  if (!dirty.size && !gone.size) { saveState.value = 'saved'; return true; }
  const ids = [...dirty], dels = [...gone]; dirty.clear(); gone.clear();
  flushing = db.write('objects', ids.map((i) => map.get(i)).filter(Boolean), dels).then(() => {
    saveState.value = dirty.size || gone.size ? 'saving' : 'saved';
    chan?.postMessage({ from: me, ids, dels }); return true;
  }, (e) => {
    // 沒寫進去的留著，之後再試。這段時間裡又改過、又刪掉的以新的為準
    ids.forEach((i) => { if (!gone.has(i)) dirty.add(i); }); dels.forEach((i) => { if (!dirty.has(i)) gone.add(i); });
    saveState.value = 'error'; emit({ type: 'save-error', error: e });
    clearTimeout(timer); timer = setTimeout(flush, 8000); return false;
  }).finally(() => { flushing = null; });
  return flushing;
}

// ---------- 讀 ----------
function touchLinks(before, after) {
  const of = (o) => (Array.isArray(o?.links) ? o.links.filter((l) => l?.to) : []), drop = (o) => { for (const l of of(o)) idx.in.get(l.to)?.delete(o.id); };
  const add = (o) => { for (const l of of(o)) { let s = idx.in.get(l.to); if (!s) idx.in.set(l.to, s = new Set()); s.add(o.id); } };
  if (before?.links !== after?.links || !after) { drop(before); if (after) add(after); for (const l of [...of(before), ...of(after)]) osig(l.to).value++; }
}
function put(id, next) {
  const prev = map.get(id);
  if (next) { map.set(id, next); dirty.add(id); gone.delete(id); } else { map.delete(id); dirty.delete(id); gone.add(id); }
  touchLinks(prev, next);
  const kind = (next || prev).kind;
  kindCache.delete(kind); osig(id).value++; ksig(kind).value++; ksig('*').value++;
}
const alive = (o) => !o.deletedAt;

// ---------- 交易與復原 ----------
let cur = null;
const undoStack = [], redoStack = [], extra = new Map();
const LIMIT = 200;
function record(id) { if (cur && !cur.before.has(id)) cur.before.set(id, map.get(id) || null); }
function changedFields(a, b) { const out = []; for (const k of new Set([...Object.keys(a || {}), ...Object.keys(b || {})])) if (a?.[k] !== b?.[k] && k !== 'version' && k !== 'rev' && k !== 'updatedAt') out.push(k); return out; }
// 改過幾次：分頁之間比新舊用。平常就是 version；流程的 version 是給人看的 '1.0.0'（文字，不能加一），所以另外記在 rev
const editsOf = (o) => (typeof o?.version === 'string' ? o.rev : o?.version) || 0;
const setEdits = (o, n) => { if (typeof o.version === 'string') o.rev = n; else o.version = n; return o; };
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
    } else { undoStack.push({ ...entry, merge: opts.merge, t: Date.now() }); if (undoStack.length > LIMIT) undoStack.shift(); }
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
      else if (!now || !from) put(c.id, setEdits({ ...to, updatedAt: nowISO() }, editsOf(now || to) + 1));
      else { const n = { ...now }; for (const k of changedFields(from, to)) if (now[k] === from[k] || JSON.stringify(now[k]) === JSON.stringify(from[k])) { if (to[k] === undefined) delete n[k]; else n[k] = to[k]; } setEdits(n, editsOf(now) + 1).updatedAt = nowISO(); put(c.id, n); }
      inverse.push({ id: c.id, before: now, after: map.get(c.id) || null });
    }
  });
  schedule(); emit({ type: 'change', label: (dir === 'undo' ? '復原：' : '重做：') + entry.label, source: 'undo', at: nowISO(), changes: inverse });
}

// 上鎖的空間（modules/spaces）先遮起來的東西：all() 一律不給，畫面才不會不小心露出來。
// 要完整資料的（同步、備份、搜尋索引）用 everything()，不會把鎖著的當成刪掉了
let hidden = null; const veilSig = signal(0);

export const store = {
  tx,
  get lastTx() { return tx.last; },
  get(id) { if (!id) return null; osig(id).value; return map.get(id) || null; },
  peek: (id) => map.get(id) || null,
  has: (id) => map.has(id),
  // 某一種物件的全部（不含垃圾桶）。opts.trash 只看垃圾桶；opts.archived=false 不含封存；
  // opts.veiled 連上鎖空間裡的也要（含封存）：只給不會顯示內容的用途，例如算忙不忙、改連結
  all(kind, { trash = false, archived = true, veiled = false } = {}) {
    ksig(kind).value;
    let c = kindCache.get(kind);
    if (!c) { c = [...map.values()].filter((o) => o.kind === kind); kindCache.set(kind, c); c.whole = c.filter(alive); c.live = hidden ? c.whole.filter((o) => !hidden(o)) : c.whole; c.active = c.live.filter((o) => !o.archived); c.dead = c.filter((o) => o.deletedAt); }
    return trash ? c.dead : veiled ? c.whole : archived ? c.live : c.active;
  },
  where(kind, fn, opts) { return store.all(kind, opts).filter(fn); },
  everything({ trash = false } = {}) { ksig('*').value; return [...map.values()].filter((o) => (trash ? o.deletedAt : alive(o))); },
  count(kind) { return store.all(kind).length; },
  veil(fn) { if (!fn && !hidden) return; hidden = fn || null; kindCache.clear(); batch(() => { veilSig.value++; for (const s of kindSig.values()) s.value++; }); },
  veiled(o) { veilSig.value; return !!(o && hidden?.(o)); },

  create(kind, data = {}, opts = {}) {
    return tx(opts.label || '新增', () => {
      const id = data.id || newId(kind), t = nowISO();
      const base = { id, kind, title: '', icon: null, color: null, cover: null, tags: [], spaceId: null, folderId: null, links: [], props: {}, pinned: false, archived: false, locked: false, visibility: 'private', createdAt: t, updatedAt: t, deletedAt: null, version: 1, syncStatus: 'local', source: 'chizu' };
      const def = defaults.get(kind), o = { ...base, ...(typeof def === 'function' ? def(data) : def), ...data, id, kind };
      record(id); put(id, o); return o;
    }, opts);
  },
  // patch：要改的欄位，或 (草稿) => void 直接改草稿（適合改深層內容）
  update(id, patch, opts = {}) {
    const old = map.get(id); if (!old) return null;
    let next;
    if (typeof patch === 'function') { next = structuredClone(old); const r = patch(next); if (r && typeof r === 'object') next = r.kind ? r : { ...next, ...r }; }   // 只回幾個欄位的當補丁，其他欄位要留著
    else { if (!Object.keys(patch).some((k) => patch[k] !== old[k])) return old; next = { ...old, ...patch }; }
    next.id = id; next.kind = old.kind; setEdits(next, (editsOf(old) || 1) + 1); if (!opts.keepTime) next.updatedAt = nowISO(); if (next.syncStatus === 'synced') next.syncStatus = 'local';
    return tx(opts.label || '修改', () => { record(id); put(id, next); return next; }, opts);
  },
  updateMany(ids, patch, opts = {}) { return tx(opts.label || `修改 ${ids.length} 項`, () => ids.map((i) => store.update(i, patch)), opts); },
  setProp(id, key, value, opts) { const o = map.get(id); return o && store.update(id, { props: { ...o.props, [key]: value } }, opts); },
  remove(ids, opts = {}) { const list = [].concat(ids).filter((i) => map.has(i)); return tx(opts.label || (list.length > 1 ? `刪除 ${list.length} 項` : '刪除'), () => { list.forEach((i) => store.update(i, { deletedAt: nowISO() })); return list.length; }, opts); },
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
  // 指定某一步復原（提示訊息上的「復原」、AI 操作紀錄用），不影響其他步
  undoStep(id) { const x = extra.get(id); if (x) { extra.delete(id); undoSig.value++; x.run(); return x.label; } const i = undoStack.findIndex((e) => e.id === id); if (i < 0) return null; const [e] = undoStack.splice(i, 1); revert(e, 'undo'); redoStack.push(e); undoSig.value++; return e.label; },
  // 不是物件的改動（例如切換外觀）也能復原：登記一個復原的函式，回傳的 id 和一般步驟一樣交給 undoStep。不排進 ⌘Z，免得人在寫筆記時按復原，換掉的卻是外觀
  addUndo(label, run) { const id = 'x' + shortId(); extra.set(id, { label, run }); if (extra.size > 60) extra.delete(extra.keys().next().value); return id; },
  canStep(id) { undoSig.value; return extra.has(id) || undoStack.some((e) => e.id === id); },
  canUndo() { undoSig.value; return undoStack.length > 0; },
  canRedo() { undoSig.value; return redoStack.length > 0; },
  history() { undoSig.value; return undoStack.slice().reverse().map(({ id, label, source, at, changes }) => ({ id, label, source, at, count: changes.length, ids: changes.map((c) => c.id) })); },

  // ---- 其他 ----
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  setDefaults(kind, d) { defaults.set(kind, d); },
  flush, isTemporary,
  // 匯入備份用：原樣放進來（保留 id、時間、版本）
  importRaw(objects, { overwrite = false } = {}) { let n = 0; batch(() => { for (const o of objects) { if (!o?.id || !o.kind) continue; const old = map.get(o.id); if (old && !overwrite && editsOf(old) >= editsOf(o)) continue; put(o.id, mend(o, defOf(o.kind))); n++; } }); schedule(); emit({ type: 'import', count: n }); return n; },
  // 模組都登記好、知道每種東西該有哪些欄位之後跑一次（shell/main.mjs）。只換記憶體裡的，不寫回去
  mend() { let n = 0; batch(() => { for (const [id, o] of map) { const ok = mend(o, defOf(o.kind)); if (ok === o) continue; map.set(id, ok); touchLinks(o, ok); kindCache.delete(o.kind); osig(id).value++; ksig(o.kind).value++; ksig('*').value++; n++; } }); return n; }
};

// ---------- 開機 ----------
export const ready = (async () => {
  const list = await db.all('objects');
  untracked(() => batch(() => { for (const o of list) { if (!o?.id || !o.kind) continue; map.set(o.id, o); for (const l of Array.isArray(o.links) ? o.links.filter((x) => x?.to) : []) { let s = idx.in.get(l.to); if (!s) idx.in.set(l.to, s = new Set()); s.add(o.id); } } for (const k of new Set(list.map((o) => o?.kind))) ksig(k).value++; ksig('*').value++; }));
  loaded.value = true;
  try {
    let key = await db.kvGet('channel'); if (!key) { key = shortId(12); await db.kvSet('channel', key); }
    chan = new BroadcastChannel('chizu:' + key);                                    // 頻道名跟著資料庫走，不同帳號不會互相收到
    chan.unref?.();                                                                 // Node 也有 BroadcastChannel，開著就不會自己結束：測試在 Node 載到資料層時，跑完要能收工（瀏覽器沒有 unref，也用不到）
    chan.onmessage = async ({ data }) => {
      if (!data || data.from === me) return;
      const rows = await db.getMany('objects', data.ids);
      batch(() => {
        rows.forEach((o) => { if (!o) return; const mine = map.get(o.id); if (dirty.has(o.id) && editsOf(mine) > editsOf(o)) return; put(o.id, o); dirty.delete(o.id); });
        (data.dels || []).forEach((id) => { if (map.has(id)) { put(id, null); gone.delete(id); } });
      });
      emit({ type: 'remote', ids: data.ids });
    };
  } catch { /* 舊瀏覽器沒有 BroadcastChannel：單分頁照常使用 */ }
  return store;
})();
if (typeof addEventListener === 'function') { addEventListener('pagehide', () => { flush(); }); addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flush(); }); }
