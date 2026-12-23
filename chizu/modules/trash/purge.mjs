// 垃圾桶的規則：放幾天、還剩幾天、永久刪除時連沒有別人在用的附件一起清、到期自動清。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf, kindInfo } from '../../core/registry.mjs';

const DAY = 86400000;
export const KEEP = [[7, '7 天'], [14, '14 天'], [30, '30 天'], [90, '90 天'], [0, '一直放著']];
export const keepDays = () => settings.get('trash.days', 30);
// 還剩幾天；0 是今天就會清，null 是不會自動清
export function leftDays(o, days = keepDays(), now = Date.now()) { const t = Date.parse(o.deletedAt); return !days || !t ? null : Math.max(0, Math.ceil((t + days * DAY - now) / DAY)); }
export const inTrash = () => store.everything({ trash: true }).sort((a, b) => (a.deletedAt < b.deletedAt ? 1 : -1));

// 永久刪除。附件要看還有沒有別人在用：其他東西（垃圾桶裡的也算）、它們的舊版本、設定（頭像這類）
export async function purge(ids) {
  const gone = new Set(ids), mine = new Set(), used = new Set(); for (const id of ids) blobIdsIn(store.peek(id), mine);
  await db.scan('versions', (v) => { blobIdsIn(v.data, gone.has(v.obj) ? mine : used); });
  if (mine.size) { for (const o of [...store.everything(), ...store.everything({ trash: true })]) if (!gone.has(o.id)) blobIdsIn(o, used); blobIdsIn(settings.dump(), used); }
  const n = await store.destroy(ids), files = [...mine].filter((b) => !used.has(b)); if (files.length) await blobs.remove(files);
  return { n, files: files.length };
}
export async function sweep() { const days = settings.peek('trash.days', 30); if (!days) return null; const old = inTrash().filter((o) => leftDays(o, days) === 0); return old.length ? purge(old.map((o) => o.id)) : null; }
// 開機後閒下來再清，之後每六小時看一次（有人會好幾天不關分頁）
export function startSweep() { const run = () => sweep().catch((e) => console.warn('垃圾桶沒有清成', e)); setTimeout(run, 9000); setInterval(run, 6 * 3600000); }

// 它原本放在哪裡；那個地方也在垃圾桶時，要一起放回來才找得到
const HOMES = ['folderId', 'projectId', 'collectionId', 'deckId', 'wallId', 'boardId', 'calendarId', 'parentId', 'spaceId'];
export const homeInTrash = (o) => HOMES.map((k) => store.peek(o[k])).find((p) => p?.deletedAt) || null;
export function putBack(ids) {
  const list = new Set([].concat(ids)); for (const id of list) { const p = homeInTrash(store.peek(id) || {}); if (p) list.add(p.id); }   // 上一層也在垃圾桶就一起，一路往上
  store.restore([...list], { label: list.size > 1 ? `放回 ${list.size} 項` : '從垃圾桶放回' }); return [...list];
}
export const nameOf = (o) => titleOf(o) || `沒有標題的${kindInfo(o.kind).name || '項目'}`;
