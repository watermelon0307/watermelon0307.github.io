// Obsidian：把筆記寫成筆記庫裡的一個資料夾。預設只從芝芝寫過去，在 Obsidian 改過的檔案不會蓋掉。
// 打開雙向之後，那邊改的、新增的、搬家的、刪掉的也會收進來；兩邊改到同一則就列成衝突，兩份都留著。
//   記錄（kv 的 vault:<地點>）= { files:{ 路徑:{ id, hash 上次兩邊一致時的雜湊, mark 大小與時間, hold? } }, brake? }
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { db } from '../core/db.mjs';

import { nowISO } from '../core/time.mjs';
import { filesOf } from '../connect/index.mjs';
import { book } from './local.mjs';
import { Repo, RepoError } from './repo.mjs';
import { rulesOf } from './parts.mjs';
import { same } from './delta.mjs';
import { sha256, utf8, blobsIn, steadyId } from './bytes.mjs';

export const VAULT = '芝芝';
const keyOf = (id) => 'vault:' + id, markOf = (f) => (f.etag || f.size || f.at ? `${f.etag || ''}|${f.size ?? ''}|${f.at || ''}` : ''), isNote = (p) => /\.md$/i.test(p), PLACE = new Uint8Array([1]);
const FIELDS = ['title', 'blocks', 'tags', 'aliases', 'customProperties', 'folderId'];

async function walk(repo) {
  const out = new Map(), go = async (dir, rel) => { for (const f of await repo.list(dir)) { if (f.name.startsWith('.')) continue; const r = rel ? `${rel}/${f.name}` : f.name; if (f.dir) await go(`${dir}/${f.name}`, r); else out.set(r, f); } };
  await go(repo.root, ''); return out;
}
/** 芝芝這邊現在該有哪些檔案 → Map(路徑 → { id, hash, size, data | read() }) */
async function wanted(p, rec) {
  const { objectsToVault } = await import('../fmt/obsidian.mjs'), { wants, maxFile } = rulesOf(p), notes = store.all('note').filter((o) => wants(o) && !o.sample), need = new Set(notes.flatMap((o) => [...blobsIn(o)])), rows = (await db.getMany('blobs', [...need])).filter((b) => b?.blob && b.size <= maxFile), marks = rows.map((b) => ({ id: b.id, name: b.name, bytes: new Uint8Array(PLACE), row: b }));
  const files = objectsToVault({ notes, folders: store.all('folder'), attachments: marks }), at = new Map(marks.map((m) => [m.bytes, m.row])), out = new Map(), names = Object.keys(files);
  for (const [i, path] of names.entries()) {
    const data = files[path], row = at.get(data); if (path.endsWith('/')) continue;
    if (row) out.set(path, { id: row.id, size: row.size, hash: rec[path]?.id === row.id ? rec[path].hash : await sha256(row.blob), read: () => row.blob }); else { const bytes = utf8(data); out.set(path, { id: notes[i].id, size: bytes.length, hash: await sha256(bytes), data: bytes }); }
  }
  return out;
}
export async function runVault(p, { signal, report }) {
  const repo = new Repo({ files: filesOf(p.connId), root: p.dir || VAULT, signal }), st = (await book.get('kv', keyOf(p.id))) || { files: {} }, notes = { edited: [], taken: [] }, out = { pushed: 0, pulled: 0, conflicts: 0 }; let rec = st.files; const save = () => book.set('kv', keyOf(p.id), { ...st, files: rec });
  report({ text: '看看有什麼改過', at: 0.05 }); let there = await walk(repo); if (!there.size) rec = {};                 // 整個資料夾不見：重新放一份，不當成使用者把筆記全刪了
  const edited = new Map(), vanished = [], fresh = [...there.keys()].filter((x) => !rec[x]);
  for (const [path, r] of Object.entries(rec)) {
    const now = there.get(path); if (!now) { vanished.push(path); continue; } if (r.mark && r.mark === markOf(now)) continue;
    const bytes = await repo.read(repo.at(path)), hash = await sha256(bytes); if (hash === r.hash) r.mark = markOf(now); else edited.set(path, { bytes, hash, at: now.at });
  }
  if (p.twoWay) {
    if (vanished.length > 5 && vanished.length > Object.keys(rec).length * 0.3 && !st.brake) throw new RepoError(`Obsidian 裡一次少了 ${vanished.length} 個檔案，先停下來`, 'brake', ['是你刪的：選「照著刪」，芝芝裡的會移到垃圾桶', '不是的話：選「放回去」，重新寫一次']);
    const deleting = st.brake !== 'back'; Object.assign(out, await takeIn({ p, repo, rec, edited, fresh, vanished: deleting ? vanished : [], out, report })); delete st.brake; await save();
  } else for (const path of vanished) delete rec[path];
  const want = await wanted(p, rec), held = new Set(store.all('conflict').filter((c) => c.b?.device === 'Obsidian' || c.a?.device === 'Obsidian').map((c) => c.objectId)), list = [];
  for (const [path, w] of want) {
    const r = rec[path], now = there.get(path); if (r?.hash === w.hash && now) continue;
    if (held.has(w.id)) continue; if (r && edited.has(path) && !p.twoWay) { notes.edited.push(path); continue; }
    if (!r && now) { const got = await sha256(await repo.read(repo.at(path))); if (got === w.hash) { rec[path] = { id: w.id, hash: w.hash, mark: markOf(now) }; continue; } if (!p.twoWay) { notes.taken.push(path); continue; } }
    list.push({ path: repo.at(path), rel: path, w, data: w.read ? w.read() : w.data, type: w.data ? 'text/markdown;charset=utf-8' : undefined });
  }
  const total = list.length || 1; await repo.send(list, '', { onDone: async ({ rel, w }) => { rec[rel] = { id: w.id, hash: w.hash, mark: '' }; out.pushed++; report({ text: '寫到 Obsidian', at: 0.3 + 0.6 * (out.pushed / total) }); if (out.pushed % 20 === 0) await save(); } });
  // 芝芝裡改名、搬家、刪掉的：舊檔沒被動過才拿掉
  for (const path of Object.keys(rec)) if (!want.has(path) && !held.has(rec[path].id) && !rec[path].theirs) { if (there.has(path) && !edited.has(path)) await repo.remove(repo.at(path)); else if (there.has(path)) notes.edited.push(path); delete rec[path]; }
  if (list.length) there = await walk(repo); for (const [path, r] of Object.entries(rec)) if (!r.mark && there.has(path)) r.mark = markOf(there.get(path)); await save();
  return { ...out, count: [...want.keys()].filter(isNote).length, files: [...want.keys()].filter((x) => !isNote(x)).length, bytes: [...want.values()].reduce((n, w) => n + w.size, 0), notes: { edited: notes.edited.slice(0, 20), taken: notes.taken.slice(0, 20), nEdited: notes.edited.length, nTaken: notes.taken.length } };
}
/** 一次少了很多檔案時，使用者的決定：'delete' 照著刪、'back' 放回去 */
export async function releaseBrake(id, how) { const st = await book.get('kv', keyOf(id)); if (st) await book.set('kv', keyOf(id), { ...st, brake: how }); }

// ── 收進來 ──
async function takeIn({ p, repo, rec, edited, fresh, vanished, report }) {
  const got = { pulled: 0, conflicts: 0 }, news = new Map(); for (const path of fresh) { const bytes = await repo.read(repo.at(path)); news.set(path, { bytes, hash: await sha256(bytes) }); }
  // 搬家或改名：不見的那一個和新出現的內容一樣，就是同一則
  const from = new Map(vanished.map((x) => [rec[x].hash, x])), moves = new Map(); for (const [path, n] of news) { const old = from.get(n.hash); if (old) { moves.set(path, old); from.delete(n.hash); } }
  const now = await wanted(p, rec), idNow = new Map([...now].map(([path, w]) => [path, w.id])), context = {}, put = (path, bytes) => { context[path] = bytes; };
  for (const [path] of now) if (!edited.has(path)) put(path, isNote(path) ? '' : PLACE); for (const path of Object.keys(rec)) if (!(path in context) && !vanished.includes(path)) put(path, isNote(path) ? '' : PLACE); for (const [path, e] of [...edited, ...news]) put(path, e.bytes);
  if (!edited.size && !news.size && !vanished.length) return got; report({ text: '收進 Obsidian 改過的', at: 0.2 });
  const { vaultToObjects } = await import('../fmt/obsidian.mjs'), v = vaultToObjects(context), ids = new Map(), real = (path) => rec[path]?.id || (moves.has(path) ? rec[moves.get(path)].id : null) || idNow.get(path);
  for (const n of v.notes) ids.set(n.id, real(n.vault.path) || n.id); for (const a of v.attachments) ids.set(a.id, real(a.path) || a.id);
  const dirs = folderPaths(); for (const f of v.folders) ids.set(f.id, dirs.get(f.vault.path) || f.id);
  const fix = (o) => JSON.parse(JSON.stringify(o).replace(/(?:note|blob|folder)_[0-9A-Z]{26}/g, (i) => ids.get(i) || i)), used = new Set();
  const wantFiles = new Set(v.notes.filter((n) => edited.has(n.vault.path) || news.has(n.vault.path)).flatMap((n) => [...blobsIn(n)])); for (const a of v.attachments) if (news.has(a.path) && !moves.has(a.path) && wantFiles.has(a.id)) await blobs.put(new Blob([news.get(a.path).bytes], { type: a.mime }), { id: ids.get(a.id), name: a.name });
  store.tx('從 Obsidian 收進來', () => {
    const makeFolder = (id) => { const f = v.folders.find((x) => ids.get(x.id) === id); if (!f || store.has(id) || used.has(id)) return; used.add(id); const { vault, ...o } = fix(f); if (o.parentId) makeFolder(o.parentId); store.create('folder', o); };
    for (const raw of v.notes) {
      const path = raw.vault.path, e = edited.get(path) || news.get(path); if (!e) continue; const o = fix(raw), cur = store.peek(o.id), was = rec[moves.get(path) || path]; if (o.folderId) makeFolder(o.folderId);
      if (!cur || !was) { store.create('note', { ...o, source: 'obsidian' }); rec[path] = { id: o.id, hash: e.hash, mark: '' }; got.pulled++; continue; }
      const mine = now.get(moves.get(path) || path)?.hash !== was.hash, diffs = FIELDS.filter((k) => !same(shape(k, o[k]), shape(k, cur[k]))); keepIds(o.blocks, cur.blocks); if (moves.has(path)) delete rec[moves.get(path)]; rec[path] = { id: o.id, hash: e.hash, mark: '' }; if (!diffs.length) continue;
      if (!mine) { store.update(o.id, { ...Object.fromEntries(diffs.map((k) => [k, o[k] ?? null])), excerpt: o.excerpt, links: o.links, vault: o.vault, deletedAt: null }); got.pulled++; continue; }
      for (const k of diffs) { store.create('conflict', clash(cur, k, o[k], e.at)); got.conflicts++; }
    }
    for (const path of vanished) { const r = rec[path]; if (!r) continue; const same = now.get(path)?.hash === r.hash; delete rec[path]; if (isNote(path) && same && store.peek(r.id) && ![...moves.values()].includes(path)) { store.remove(r.id); got.pulled++; } }                     // 芝芝這邊又改過的留著，等一下會重新寫過去
  }, { source: 'sync' });
  for (const a of v.attachments) if (news.has(a.path)) { if (moves.has(a.path)) delete rec[moves.get(a.path)]; rec[a.path] = { id: ids.get(a.id), hash: news.get(a.path).hash, mark: '', theirs: true }; }          // 那邊原本就有的檔案，永遠不去刪它
  return got;
}
// 空的和沒有是一樣的；區塊的編號每次讀都會換，不算改過
const shape = (k, v) => (k === 'blocks' ? JSON.stringify(v || [], (key, x) => (key === 'id' ? undefined : x)) : v == null || v === '' || (typeof v === 'object' && !Object.keys(v).length) ? null : v);
function keepIds(now = [], old = []) { const left = new Map(); for (const b of old || []) { const k = shape('blocks', [b]); (left.get(k) || left.set(k, []).get(k)).push(b.id); } for (const b of now || []) { const id = left.get(shape('blocks', [b]))?.shift(); if (id) b.id = id; } }
const clash = (cur, path, value, at) => ({ id: steadyId('conflict', JSON.stringify([cur.id, path, cur[path] ?? null, value ?? null])), title: cur.title, objectId: cur.id, objectKind: 'note', path, was: null, a: { value: cur[path] ?? null, device: '芝芝', at: cur.updatedAt }, b: { value: value ?? null, device: 'Obsidian', at: at || nowISO() }, both: false, spaceId: cur.spaceId ?? null, source: 'sync' });
function folderPaths() { const out = new Map(), by = new Map(store.all('folder').map((f) => [f.id, f])), path = (f) => (f.parentId && by.has(f.parentId) ? path(by.get(f.parentId)) + '/' : '') + f.title; for (const f of by.values()) out.set(path(f), f.id); return out; }
export async function checkVault(p, { signal, report }) {
  const repo = new Repo({ files: filesOf(p.connId), root: p.dir || VAULT, signal }), rec = (await book.get('kv', keyOf(p.id)))?.files || {}, bad = [], list = Object.entries(rec); let bytes = 0;
  for (const [i, [path, r]] of list.entries()) { report({ text: path.split('/').pop(), at: i / list.length }); let b = null; try { b = await repo.read(repo.at(path)); } catch (e) { if (e.code !== 'notfound') throw e; } bytes += b?.length || 0; if (!b) bad.push({ path, name: path.split('/').pop(), why: '不見了' }); else if ((await sha256(b)) !== r.hash) bad.push({ path, name: path.split('/').pop(), why: '在 Obsidian 改過', soft: true }); }
  return { objects: list.filter(([x]) => isNote(x)).length, files: list.filter(([x]) => !isNote(x)).length, bytes, bad };
}
