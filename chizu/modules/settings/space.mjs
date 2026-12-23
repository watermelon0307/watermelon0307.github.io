// 算出空間用在哪裡、哪些附件已經沒有人用。數字是估計：瀏覽器自己的壓縮和索引算不到。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { kindInfo } from '../../core/registry.mjs';

const bytesOf = (v) => new Blob([JSON.stringify(v) || '']).size, breath = () => new Promise((ok) => setTimeout(ok));
export async function measure() {
  const all = [...store.everything(), ...store.everything({ trash: true })], by = new Map(); for (const o of all) { let k = by.get(o.kind); if (!k) by.set(o.kind, k = []); k.push(o); }
  const kinds = []; for (const [kind, list] of by) { kinds.push({ kind, name: kindInfo(kind).name || kind, icon: kindInfo(kind).icon || 'cube', n: list.filter((o) => !o.deletedAt).length, dead: list.filter((o) => o.deletedAt).length, bytes: bytesOf(list) }); await breath(); }
  const files = (await blobs.all()).map((b) => b.size || b.blob?.size || 0), old = { n: 0, bytes: 0 }, runs = { n: 0, bytes: 0 };
  await db.scan('versions', (v) => { old.n++; old.bytes += v.bytes || bytesOf(v.data); }); await db.scan('runs', (r) => { runs.n++; runs.bytes += bytesOf(r); });
  const points = (await db.kvGet('flow.snapshots')) || [], est = await db.estimate(), sum = (l, f) => l.reduce((n, x) => n + f(x), 0);
  return { kinds: kinds.sort((a, b) => b.bytes - a.bytes), objects: sum(kinds, (k) => k.bytes), files: { n: files.length, bytes: sum(files, (x) => x) }, versions: old, runs, points: { n: points.length, bytes: sum(points, (p) => p.bytes || 0) }, used: est.used, quota: est.quota, persisted: est.persisted };
}
// 沒有任何東西、舊版本或設定指到的附件；還原點裡提到的也算有人用
export async function unusedFiles() {
  const used = new Set(); for (const o of [...store.everything(), ...store.everything({ trash: true })]) blobIdsIn(o, used); blobIdsIn(settings.dump(), used); await db.scan('versions', (v) => blobIdsIn(v.data, used)); await db.scan('runs', (r) => blobIdsIn(r, used));
  const { pointBlobs } = await import('../history/points.mjs'); await pointBlobs(used);
  const day = Date.now() - 86400000;                                                // 剛放進來的可能還沒連到東西上
  return (await blobs.all()).filter((b) => !used.has(b.id) && Date.parse(b.at || 0) < day).map((b) => ({ id: b.id, name: b.name, size: b.size || 0 }));
}
