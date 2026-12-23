// 離線準備：請瀏覽器留住資料、確認整個芝芝已經存在這台裝置、看看接下來幾天用到的附件有沒有缺。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { db } from '../../core/db.mjs';
import { occurrences } from '../../core/agenda.mjs';
import { today, addDays } from '../../core/time.mjs';
import { blobsIn } from '../../sync/bytes.mjs';

const app = async () => { try { const r = await navigator.serviceWorker?.getRegistration?.(); return !!r?.active; } catch { return false; } };
/** → [{ ok, title, text }]，全部 ok 就能放心出門 */
export async function prepare({ days = 3 } = {}) {
  let kept = false; try { kept = !!(await navigator.storage?.persisted?.()) || !!(await navigator.storage?.persist?.()); } catch { /* 有些瀏覽器沒有這個功能 */ }
  const ready = await app(), seen = new Map(), add = (o) => { if (o && !o.deletedAt && !o.secret) seen.set(o.id, o); };
  for (const o of occurrences(today(), addDays(today(), days))) { add(o.event); for (const l of store.linksOf?.(o.event.id) || []) add(store.peek(l.id)); }
  const list = [...seen.values()], need = [...new Set(list.flatMap((o) => [...blobsIn(o)]))], rows = need.length ? await db.getMany('blobs', need) : [], have = new Set(rows.filter((b) => b?.blob).map((b) => b.id)), lost = list.filter((o) => [...blobsIn(o)].some((id) => !have.has(id)));
  return [
    { ok: ready, title: ready ? '沒有網路也打得開' : '還沒存好離線版', text: ready ? '筆記、日程、待辦都在這台裝置上' : '連著網路的時候多開一會兒，或把芝芝加到主畫面' },
    { ok: !lost.length, title: lost.length ? `${lost.length} 件的附件還在雲端` : `接下來 ${days} 天要用的都在`, text: lost.length ? lost.slice(0, 3).map((o) => `「${titleOf(o)}」`).join('') + '，出門前先打開一次' : need.length ? `${need.length} 個附件都在這台裝置上` : '行程連著的筆記都能看' },
    { ok: kept, title: kept ? '瀏覽器會留住資料' : '瀏覽器可能會清掉資料', text: kept ? '空間不夠時也不會先刪芝芝' : '把芝芝加到主畫面，或先備份一份' }
  ];
}
