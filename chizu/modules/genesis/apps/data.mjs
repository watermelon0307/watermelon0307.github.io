// 一個應用用了多少空間、存在哪裡、放在哪些順手的地方。
import { store } from '../../../core/store.mjs';
import { blobs, blobIdsIn } from '../../../core/blobs.mjs';
import { settings } from '../../../core/settings.mjs';
import { dropApp, specOf } from '../../../genesis/install.mjs';

const recordsOf = (app) => { const cols = new Set(Object.values(app.tables || {})); return store.all('record').filter((r) => cols.has(r.collectionId)); };
export const sizeText = (n) => (n < 1000 ? `${n} B` : n < 1e6 ? `${Math.round(n / 1000)} KB` : `${(n / 1e6).toFixed(1)} MB`);
/** 資料、圖片與檔案各多大；圖片存在檔案庫，要一個一個量 */
export async function spaceOf(id) {
  const app = store.peek(id), recs = recordsOf(app); let files = 0, media = 0; for (const b of blobIdsIn([app.spec, recs])) { const f = await blobs.get(b).catch(() => null); if (f) { files++; media += f.blob?.size ?? f.size ?? 0; } }
  const text = new Blob([JSON.stringify([app, recs])]).size; return { records: recs.length, files, media, text, total: text + media };
}
/** 會同步到哪些地方。同步是整個芝芝一起設定的，這裡只照實說現在的狀態 */
export async function syncedTo(id) { const m = await import('../../../sync/index.mjs'); await m.placesReady(); const app = store.peek(id); return m.places.value.filter((p) => !p.paused && m.rulesOf(p).wants(app)).map((p) => m.nameOf(p)); }

/** 只留在這台裝置，或跟著整個芝芝一起同步。資料表、紀錄、流程、助手都跟著應用走（sync/parts.mjs 的 staysHere） */
export function setOnlyHere(id, on) { const app = store.peek(id); store.update(id, { onlyHere: on ? true : undefined }, { label: `「${app.title}」${on ? '只留在這台裝置' : '一起同步'}` }); }

// ---------- 今日頁 ----------
const ID = 'genesis.app', board = () => import('../../today/board.mjs');
/** 今日頁現在的版面有沒有放這個應用；小工具沒有挑過時是全部都放 */
export async function onToday(id) { const it = (await board()).currentLayout().items.find((i) => i.id === ID); return !!it && (!it.cfg?.ids?.length || it.cfg.ids.includes(id)); }
export async function toggleToday(id, all) {
  const { currentLayout, saveLayout } = await board(), L = currentLayout(), it = L.items.find((i) => i.id === ID), ids = it?.cfg?.ids || [], on = !!it && (!ids.length || ids.includes(id));
  if (!it) saveLayout(L.id, (l) => ({ items: [...l.items, { id: ID, size: 'm', cfg: { ids: [id] } }] })); else { const next = on ? (ids.length ? ids : all).filter((x) => x !== id) : [...ids, id]; saveLayout(L.id, (l) => ({ items: next.length ? l.items.map((i) => (i.id === ID ? { ...i, cfg: { ...i.cfg, ids: next } } : i)) : l.items.filter((i) => i.id !== ID) })); } return !on;
}
/** 刪除：應用、資料、流程和它的助手一起進垃圾桶；側欄的捷徑拿掉 */
export function removeApp(id) { const app = store.peek(id), who = app.helper?.persona; dropApp(id); if (who && store.has(who)) store.remove(who, { undo: false }); if (settings.peek('genesis.pins', []).includes(id)) settings.set('genesis.pins', (l = []) => l.filter((x) => x !== id)); }
/** 只改規格裡的一小塊（顏色、開啟畫面、作者），不必留一整個版本；可以復原 */
export const tweak = (id, patch, label) => { const app = store.peek(id); store.update(id, { spec: { ...app.spec, ...patch } }, { label: label || `調整「${app.title}」` }); };
export const versionOf = (app) => specOf(app)?.version || '1.0.0';
