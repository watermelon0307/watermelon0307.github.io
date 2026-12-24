// 搬進來的共同底子：每一筆的編號由「哪個 App＋它在那邊的編號」算出來，所以同一份再匯入一次，或兩台都匯入，都不會變兩份。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { kindInfo, titleOf } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { nowISO } from '../../core/time.mjs';
import { book, stored } from '../local.mjs';
import { sha256, steadyId, blobsIn } from '../bytes.mjs';
import { diff, contentOf } from '../delta.mjs';

export class IntakeError extends Error { constructor(message, steps = [], code = 'format') { super(message); this.name = 'IntakeError'; this.steps = steps; this.code = code; } }
const cut = (s, n) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
export class Batch {
  constructor(from, name) { this.from = from; this.name = name; this.objects = []; this.blobs = new Map(); this.warnings = []; }
  id(kind, key) { return steadyId(kind, `${this.from}:${key}`); }
  add(kind, key, data) { const o = { id: this.id(kind, key), ...data, kind, source: this.from }; this.objects.push(o); return o; }
  folder(title = this.name, parentId = null, key = title) { const id = this.id('folder', 'top:' + key); return (this.objects.find((o) => o.id === id) || this.add('folder', 'top:' + key, { title, parentId })).id; }
  async file(data, name, mime = data.type || 'application/octet-stream') { const id = steadyId('blob', `${await sha256(data)}:${name}`); if (!this.blobs.has(id)) this.blobs.set(id, { blob: data instanceof Blob && data.type === mime ? data : new Blob([data], { type: mime }), name }); return id; }
  // 區塊的編號也要固定，不然同一份再匯入一次，會以為每一則都改過
  settle() {
    if (this.settled) return; this.settled = true; const map = new Map(); for (const o of this.objects) { let n = 0; if (o.blocks) for (const m of JSON.stringify(o.blocks).matchAll(/"id":"(b_[a-z0-9]{8})"/g)) if (!map.has(m[1])) map.set(m[1], 'b_' + steadyId('', `${o.id}:${n++}`).slice(1, 9).toLowerCase()); }
    if (map.size) this.objects = JSON.parse(JSON.stringify(this.objects).replace(/b_[a-z0-9]{8}/g, (i) => map.get(i) || i));
  }
  /** 轉換器給的臨時編號換成固定的 */
  adopt(objects, ids) { const s = JSON.stringify(objects).replace(/(?:note|blob|folder)_[0-9A-Z]{26}/g, (i) => ids.get(i) || i); for (const o of JSON.parse(s)) this.objects.push({ ...o, source: this.from }); }
}

const FRAME = new Set(['folder', 'collection']);                                    // 裝東西的，不算在「幾則」裡
const digest = (o) => steadyId('', contentOf(o)).slice(1);
const KEEP = new Set(['id', 'kind', 'createdAt', 'updatedAt', 'version', 'order']);
const fields = (o) => Object.fromEntries(Object.entries(o).filter(([k]) => !KEEP.has(k)));
/** 和現在比：哪些是新的、哪些來源改過（這邊沒動過才更新）、哪些在垃圾桶、哪些已經有了 */
export async function plan(batch) {
  batch.settle(); const seen = (await book.get('kv', 'imported')) || {}, uids = new Set(store.all('event').map((e) => e.uid).filter(Boolean)), fresh = [], update = [], lift = []; let same = 0; const known = (o) => { if (!FRAME.has(o.kind)) same++; };
  for (const o of batch.objects) {
    const now = store.peek(o.id); if (!now) { if (o.kind === 'event' && o.uid && uids.has(o.uid)) known(o); else fresh.push(o); continue; } if (now.deletedAt) { lift.push(o); continue; }
    const mine = Object.fromEntries(Object.keys(fields(o)).map((k) => [k, now[k]])); if (!diff(mine, fields(o)) || seen[o.id] === digest(fields(o)) || seen[o.id] !== digest(mine)) known(o); else update.push(o);
  }
  const count = new Map(); for (const o of [...fresh, ...lift, ...update]) if (o.kind !== 'folder') count.set(o.kind, (count.get(o.kind) || 0) + 1);
  const show = [...fresh, ...lift, ...update].filter((o) => !FRAME.has(o.kind)), files = [...batch.blobs.keys()].filter((id) => show.some((o) => blobsIn(o).has(id)));
  return { fresh, update, lift, same, total: show.length, files: files.length, kinds: [...count].map(([kind, n]) => ({ kind, n, name: kindInfo(kind)?.name || kind, icon: kindInfo(kind)?.icon || 'file' })), samples: show.slice(0, 5).map((o) => ({ kind: o.kind, icon: o.icon || kindInfo(o.kind)?.icon || 'file', title: cut(o.title || titleOf(o) || '未命名', 60), sub: cut(sampleSub(o), 70) })) };
}
const sampleSub = (o) => (o.kind === 'event' ? String(o.startAt || '').replace('T', ' ').slice(0, 16) : o.excerpt || (o.kind === 'task' ? o.due || '' : '') || String(o.createdAt || '').slice(0, 10));
/** 真的放進來。整批是一步，可以復原；另外記一筆，之後也能整批收回 */
export async function commit(batch, p, { spaceId = settings.peek('space', null), report = () => {} } = {}) {
  const all = [...p.fresh, ...p.lift, ...p.update], need = new Set(all.flatMap((o) => [...blobsIn(o)])), put = []; let i = 0;
  for (const [id, f] of batch.blobs) { if (!need.has(id)) continue; report({ text: '放進附件', at: i++ / need.size }); if (!(await blobs.get(id))) { await blobs.put(f.blob, { id, name: f.name }); put.push(id); } }
  const before = p.update.map((o) => { const now = store.peek(o.id); return { id: o.id, was: Object.fromEntries(Object.keys(fields(o)).map((k) => [k, now[k] ?? null])) }; });
  store.tx(`匯入 ${batch.name}`, () => { for (const o of p.fresh) store.create(o.kind, { ...o, ...(spaceId && !o.spaceId ? { spaceId } : {}) }); for (const o of p.lift) store.update(o.id, { ...fields(o), deletedAt: null }); for (const o of p.update) store.update(o.id, fields(o)); }, { source: 'import' });
  const undo = store.lastTx, seen = (await book.get('kv', 'imported')) || {}; for (const o of all) { const now = store.peek(o.id); seen[o.id] = digest(Object.fromEntries(Object.keys(fields(o)).map((k) => [k, now[k]]))); }
  const entry = { id: 'im_' + shortId(8), from: batch.from, name: batch.name, at: nowISO(), created: [...p.fresh, ...p.lift].map((o) => o.id), updated: before, blobs: put, n: p.total };
  // 沒存好就不記「匯入過」：記了卻沒有東西，下次再匯入同一份會被當成使用者自己刪掉的
  await stored('匯入');
  await book.write([{ table: 'kv', put: [['imported', seen], ['imports', [entry, ...((await book.get('kv', 'imports')) || [])].slice(0, 20)]] }]); return { id: entry.id, n: p.total, created: p.fresh.length + p.lift.length, updated: p.update.length, files: put.length, undo };
}
export const imports = async () => (await book.get('kv', 'imports')) || [];
/** 收回一次匯入：沒動過的移到垃圾桶，之後改過的留著 */
export async function undoImport(id) {
  const log = await imports(), e = log.find((x) => x.id === id); if (!e) return null; const seen = (await book.get('kv', 'imported')) || {}, alive = e.created.filter((i) => store.peek(i) && !store.peek(i).deletedAt);
  const touched = (i) => { const o = store.peek(i); return o.kind !== 'folder' && (typeof o.version === 'string' ? o.rev : o.version) > 1 && !e.updated.some((u) => u.id === i); }, keep = alive.filter(touched), inside = new Set(keep.map((i) => store.peek(i).folderId)), gone = alive.filter((i) => !keep.includes(i) && !inside.has(i));
  store.tx(`收回匯入 ${e.name}`, () => { if (gone.length) store.remove(gone); for (const u of e.updated) if (store.peek(u.id)) store.update(u.id, u.was); }, { source: 'import' }); for (const i of gone) delete seen[i];
  await book.write([{ table: 'kv', put: [['imported', seen], ['imports', log.filter((x) => x.id !== id)]] }]); return { removed: gone.length, kept: keep.length, undo: store.lastTx };
}
