// 整個芝芝的還原點。存取都沿用流程的備份引擎，這裡只加「重要動作前自動留一個」。
import { signal } from '../../core/lib.mjs';
import { blobIdsIn } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';

export const engine = () => import('../../flow/nodes/backup.mjs');
export const pointsSig = signal(0);
const bump = (x) => { pointsSig.value++; return x; };
export const listPoints = async () => (await (await engine()).listSnapshots()).slice().reverse();
export const makePoint = async (label) => bump(await (await engine()).createSnapshot(label));
export const dropPoint = async (id) => bump(await (await engine()).dropSnapshot(id));
export const comparePoint = async (id) => (await engine()).compareSnapshot(id);
export const restorePoint = async (id, opts) => bump(await (await engine()).restoreSnapshot(id, opts));

// 匯入、一次改很多筆這類動作之前呼叫。十分鐘內留過就不重複；留不成也不能擋住原本要做的事
let last = 0;
export async function pointBefore(reason) {
  if (!settings.peek('history.points', true) || Date.now() - last < 600000 || !store.everything().length) return null; last = Date.now();
  try { return await makePoint(reason); } catch (e) { console.warn('沒有留成還原點', e); return null; }
}
// 還原點裡提到的附件：清理沒人用的檔案時要避開
export async function pointBlobs(set) { for (const p of await listPoints()) { try { const d = await comparePoint(p.id); blobIdsIn(d.changed, set); blobIdsIn(d.missing, set); } catch { /* 太舊、已經清掉 */ } } return set; }
