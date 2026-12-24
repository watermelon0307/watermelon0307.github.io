// 草稿還是定稿、存一版：只動資料、不畫畫面的那一半。工具清單開機後就會載到這裡，所以不能帶樣式與元件（按鈕和選單在 state.mjs）。
import { store } from '../../core/store.mjs';
import { snapshot } from '../../core/versions.mjs';
import { nowISO } from '../../core/time.mjs';

export const openPast = (id) => import('../history/index.mjs').then((m) => m.openHistory(id));
export const isFinal = (o) => !!o?.final;
/** 定稿之後又動過：照實寫出來，不要還掛著定稿。時間只記到秒，標定稿那一下最多差 1 秒；差到 2 秒就是後來又改了 */
export const finalText = (o) => (!o?.final ? '草稿' : Date.parse(o.updatedAt) - Date.parse(o.final) >= 2000 ? '定稿後改過' : '定稿');
export const keepVersion = (id, label) => snapshot(id, '自己留的', { label: label || '自己留的', force: true });
/** 標成定稿時一起留一版，之後怎麼改都回得來 */
export async function setFinal(id, on) { store.update(id, { final: on ? nowISO() : null }, { label: on ? '標成定稿' : '改回草稿' }); if (on) await keepVersion(id, '定稿'); }
