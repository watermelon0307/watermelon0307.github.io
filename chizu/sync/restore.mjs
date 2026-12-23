// 回到以前、檢查備份。任何一份備份（這台的還原點、放在別處的、匯出的檔案）打開後都是同一個樣子：
//   { label, at, objects, files:[{ id, name, mime, size }], readFile(id) → Blob|null, vaults:[{ device, at, text }] 密碼箱的密文, short 有一部分讀不到 }
// 還原一定先比對給人看，動手前先在這台留一個還原點，整件事是一步，可以復原。
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { Engine, pointTime, iso } from './engine.mjs';
import { RepoError } from './repo.mjs';
import { scratch, stateOf } from './local.mjs';
import { places, placesReady, repoOf, nameOf, setPlace } from './places.mjs';
import { rulesOf } from './parts.mjs';
import { contentOf, diff } from './delta.mjs';
import { sha256, utf8, text, blobsIn } from './bytes.mjs';
import { newLock, openLock, makeBox } from './seal.mjs';
import { readSafes } from './safebox.mjs';

const snaps = () => import('../flow/nodes/backup.mjs');
/** 可以回去的時間點，新的在前：[{ id, from:'device'|placeId, name, at, label, count?, bytes? }] */
export async function restorePoints({ only } = {}) {
  await placesReady(); const { listSnapshots } = await snaps(), out = only && only !== 'device' ? [] : (await listSnapshots()).map((s) => ({ id: s.id, from: 'device', name: '這台裝置', at: s.at, label: s.label, count: s.count, bytes: s.bytes })), errors = [];
  for (const p of places.peek().filter((x) => x.how === 'sync' && (!only || only === x.id))) {
    try { const repo = await repoOf(p); out.push({ id: 'now', from: p.id, name: nameOf(p), at: p.status?.at || null, label: '最新的內容' }); for (const id of await repo.points()) if (pointTime(id)) out.push({ id, from: p.id, name: nameOf(p), at: iso(pointTime(id)), label: '' }); } catch (e) { errors.push({ place: p.id, name: nameOf(p), message: e.message, steps: e.steps || [] }); }
  }
  return { points: out.sort((a, b) => (a.at < b.at ? 1 : -1)), errors };
}
const lazyFiles = (repo, list) => ({ files: list.filter((f) => !f.big), async readFile(id) { const f = list.find((x) => x.id === id); if (!f || f.big) return null; const path = await repo.fileAt(f.hash), bytes = await repo.openFile(await repo.read(path), path); if ((await sha256(bytes)) !== f.hash) throw new RepoError(`附件「${f.name}」壞掉了`, 'broken'); return new Blob([bytes], { type: f.mime }); } });
export async function openPoint(point, { report = () => {} } = {}) {
  if (point.from === 'device') { const { compareSnapshot } = await snaps(), c = await compareSnapshot(point.id), now = store.everything().concat(store.everything({ trash: true })), other = new Map([...c.changed, ...c.missing].map((o) => [o.id, o])), added = new Set(c.added.map((o) => o.id)); return { label: point.label, at: point.at, objects: [...now.filter((o) => !added.has(o.id) && !other.has(o.id)), ...other.values()], files: [], readFile: async () => null }; }
  const p = places.peek().find((x) => x.id === point.from); if (!p) throw new RepoError('找不到這個地點', 'missing'); const repo = await repoOf(p), vaults = p.secret && repo.box ? (await readSafes(repo)).filter((s) => s.text) : [];
  if (point.id === 'now') { const got = await readAll(repo, { report }); return { label: `${nameOf(p)}・最新的內容`, at: point.at, objects: got.objects, vaults, short: !!got.gap, ...lazyFiles(repo, got.files) }; }
  const objects = [], files = []; let index;
  try { index = await repo.readJson(repo.baseAt(point.id, 0)); for (const [i, part] of index.parts.entries()) { report({ text: '讀回內容', at: i / index.parts.length }); const j = await repo.readJson(repo.baseAt(point.id, part.name)); if (j.type === 'chizu.backup') objects.push(...j.objects); else if (j.type === 'chizu.files') files.push(...j.files); } } catch (e) { if (!['broken', 'notfound'].includes(e.code)) throw e; throw new RepoError('這個時間的那一份讀不出來', 'broken', ['選另一個時間看看', '到「檢查備份能不能還原」補一份完整的']); }
  return { label: nameOf(p), at: iso(index.at), device: index.device, objects, vaults, ...lazyFiles(repo, files) };
}
/** 把一個地點的內容從頭讀一次，疊出現在的樣子。完全不碰這台的資料 */
export async function readAll(repo, { report = () => {} } = {}) { const s = scratch(), e = new Engine({ repo, local: s.local, state: s.state, rules: {}, report }); await e.load(); await e.meet(); const heads = await repo.heads(); if (!heads.length) throw new RepoError('這裡還沒有放好完整的一份', 'empty'); await e.pull(heads); return { objects: [...e.rows.values()].map((r) => r.s).filter(Boolean), files: [...e.files.values()], gap: e.out.gap || null, broken: e.out.broken || null }; }

// ── 匯出的檔案 ──
const MAGIC = utf8('CHIZU1\n');
/** 加密成一個檔：開頭是記號與鎖，後面是整包內容 */
export async function sealFile(bytes, pass) { const { lock, dek } = await newLock(pass), { code, ...open } = lock, head = utf8(JSON.stringify(open) + '\n'); return new Blob([MAGIC, head, await (await makeBox(dek)).seal(bytes, 'chizu')], { type: 'application/octet-stream' }); }
export async function openFile(file, { password } = {}) {
  let bytes = new Uint8Array(await file.arrayBuffer()); const at = file.lastModified ? iso(file.lastModified) : null;
  if (MAGIC.every((x, i) => bytes[i] === x)) {
    const end = bytes.indexOf(10, MAGIC.length), lock = JSON.parse(text(bytes.subarray(MAGIC.length, end))); if (!password) throw new RepoError('這個檔案有加密', 'locked', ['輸入匯出時設定的通關密語']);
    bytes = await (await makeBox(await openLock(lock, password))).open(bytes.subarray(end + 1), 'chizu');
  }
  const wrong = () => new RepoError('這不是芝芝的備份檔', 'format', ['芝芝的備份檔名是「芝芝備份 … .zip」或「.chizu」', '從別的 App 匯出的檔案，在「搬進來」選那個 App']);
  if (bytes[0] === 0x7b) { let j; try { j = JSON.parse(text(bytes)); } catch { throw wrong(); } if (j.type !== 'chizu.backup') throw wrong(); return { label: file.name, at, objects: j.objects, files: [], readFile: async () => null }; }
  if (bytes[0] !== 0x50 || bytes[1] !== 0x4b) throw wrong();
  const { unzip } = await import('../fmt/zip.mjs'); let all; try { all = unzip(bytes); } catch { throw new RepoError('這個壓縮檔打不開，可能下載時壞掉了', 'broken', ['再下載一次，或換另一份備份']); }
  const objects = [], files = [], find = (path) => all[path] || Object.entries(all).find(([k]) => k.endsWith('/' + path))?.[1];
  for (const [path, data] of Object.entries(all)) { if (!/(?:^|\/)資料\/[^/]+\.json$/.test(path)) continue; const j = JSON.parse(text(data)); if (j.type === 'chizu.backup') objects.push(...j.objects); if (j.type === 'chizu.files') files.push(...j.files); }
  if (!objects.length) throw wrong(); const safe = find('密碼箱/密碼箱.txt');
  return { label: file.name, at, objects, files, vaults: safe ? [{ device: '', at, text: text(safe) }] : [], readFile: async (id) => { const f = files.find((x) => x.id === id), d = f && find(f.path); return d ? new Blob([d], { type: f.mime }) : null; } };
}

// ── 比對、放回 ──
const isLater = (a, b) => ((a.updatedAt || '') === (b.updatedAt || '') ? (a.version || 0) > (b.version || 0) : (a.updatedAt || '') > (b.updatedAt || ''));
/** 和現在比 → { missing:[不見的], trashed:[在垃圾桶的], changed:[{ id, then, now, keys, newer }], same, extra:[那之後才有的] } */
export function compare(pack) {
  const missing = [], trashed = [], changed = [], had = new Set(); let same = 0;
  for (const o of pack.objects) { if (o.kind === 'conflict') continue; had.add(o.id); const now = store.peek(o.id); if (!now) { if (!o.deletedAt) missing.push(o); continue; } if (o.deletedAt && now.deletedAt) { same++; continue; } if (now.deletedAt && !o.deletedAt) { trashed.push(o); continue; } const d = diff(now, o); if (!d) same++; else changed.push({ id: o.id, then: o, now, keys: [...Object.keys(d.set), ...(d.gone || [])], newer: isLater(now, o) }); }
  return { missing, trashed, changed, same, extra: store.everything().filter((o) => !had.has(o.id) && o.kind !== 'conflict') };
}
/** ids：要放回哪幾項（不給就是不見的和在垃圾桶的）。回傳 { back, changed, files, undo } */
export async function restore(pack, { ids, report = () => {} } = {}) {
  const c = compare(pack), want = ids ? new Set(ids) : null, take = (o) => !want || want.has(o.id), make = c.missing.filter(take), lift = c.trashed.filter(take), change = want ? c.changed.filter(take) : [], all = [...make, ...lift, ...change.map((x) => x.then)]; if (!all.length) return { back: 0, changed: 0, files: 0, undo: null };
  await (await snaps()).createSnapshot('還原之前', { by: 'sync' }); let files = 0; const need = [...new Set(all.flatMap((o) => [...blobsIn(o)]))], lost = [];
  for (const [i, id] of need.entries()) { report({ text: '拿回附件', at: i / need.length }); if (await blobs.get(id)) continue; const f = pack.files.find((x) => x.id === id), b = f && (await pack.readFile(id).catch(() => null)); if (b) { await blobs.put(b, { id, name: f.name }); files++; } else lost.push(f?.name || id); }
  const patch = (now, then) => { const d = diff(now, then) || { set: {} }; return { ...d.set, ...Object.fromEntries((d.gone || []).map((k) => [k, k === 'deletedAt' ? null : undefined])) }; };
  store.tx(`還原 ${all.length} 項`, () => { for (const o of make) store.create(o.kind, o); for (const o of lift) store.update(o.id, { ...patch(store.peek(o.id), o), deletedAt: null }); for (const x of change) store.update(x.id, patch(store.peek(x.id), x.then)); }, { source: 'restore' });
  return { back: make.length + lift.length, changed: change.length, files, lost, undo: store.lastTx };
}

// ── 檢查：真的從頭下載一次，算雜湊，再和這台比 ──
export async function checkPlace(id, { signal, report = () => {} } = {}) {
  const p = places.peek().find((x) => x.id === id); if (!p) throw new RepoError('找不到這個地點', 'missing'); let out;
  if (p.how === 'files') out = await (await import('./tree.mjs')).checkTree(p, { signal, report }); else if (p.how === 'vault') out = await (await import('./vault.mjs')).checkVault(p, { signal, report }); else {
    const repo = await repoOf(p, signal), got = await readAll(repo, { report: (x) => report({ text: '讀回內容', at: 0.02 + 0.3 * (x.at || 0) }) }).catch((e) => { if (e.code !== 'broken') throw e; return { objects: [], files: [], broken: true }; });
    const files = got.files.filter((f) => !f.big), bad = got.broken ? [{ name: '最近完整的一份', why: '讀不出來' }] : got.gap ? [{ name: `${got.gap.device || '一台裝置'}放的一個檔案`, why: '讀不到', gap: true }] : [], sum = files.reduce((n, f) => n + f.size, 0) || 1; let bytes = 0;
    for (const f of files) { let b = null; const path = await repo.fileAt(f.hash); try { b = await repo.openFile(await repo.read(path), path); } catch (e) { if (!['notfound', 'broken'].includes(e.code)) throw e; } if (!b || (await sha256(b)) !== f.hash) bad.push({ id: f.id, name: f.name, why: b ? '內容壞掉' : '不見了' }); bytes += f.size; report({ text: `核對附件 ${f.name}`, at: 0.35 + 0.6 * (bytes / sum) }); }
    if (p.secret && repo.box) { const safes = await readSafes(repo), { meta } = await stateOf(id).load(), me = meta && (await repo.name(meta.dev)), ok = (n) => safes.some((s) => s.name === n && s.text); if (p.status?.safe && !ok(me)) bad.push({ name: '這台的密碼箱', why: '讀不出來', safe: true }); for (const s of safes) if (!s.text && s.name !== me) bad.push({ name: '另一台的密碼箱', why: '讀不出來，要在那一台上補' }); }
    const { wants } = rulesOf(p), there = new Map(got.objects.map((o) => [o.id, o])), mine = store.everything().filter((o) => wants(o) && !o.sample), not = mine.filter((o) => !there.has(o.id) || contentOf(there.get(o.id)) !== contentOf(o));
    out = { objects: got.objects.filter((o) => !o.deletedAt && o.kind !== 'conflict').length, files: files.length, bytes: repo.moved.down, bad, behind: not.length };
  }
  const checked = { at: iso(Date.now()), ok: !out.bad.length, ...out, bad: out.bad.slice(0, 50) }; await setPlace(id, (x) => ({ status: { ...x.status, checked } })); return checked;
}
/** 壞掉的從這台補上去：附件重放，內容重做一份完整的 */
export async function repairPlace(id) {
  const p = places.peek().find((x) => x.id === id), bad = p.status?.checked?.bad || []; if (p.how === 'sync') { const s = stateOf(id), { meta, files } = await s.load(), again = bad.map((b) => files.get(b.id)).filter(Boolean).map((f) => ({ ...f, up: false })); if (meta?.base) await s.save({ meta: { ...meta, base: { ...meta.base, at: 0 }, since: { files: Math.max(1, meta.since.files), bytes: meta.since.bytes } }, rows: [], files: again, drop: [] }); if (bad.some((b) => b.safe)) await setPlace(id, (x) => ({ status: { ...x.status, safe: null } })); }
  return import('./places.mjs').then((m) => m.syncPlace(id, { point: true }));
}
