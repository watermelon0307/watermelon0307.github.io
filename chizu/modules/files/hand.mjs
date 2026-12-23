// 檔案交給別的功能：誰能打開這種檔案、怎麼交過去。
// 別的模組在 defineModule 裡寫 opens:[{ title, icon, exts:['epub'], run:({ id, objId, name })→'#/reader/…' }]，這裡就會多一顆按鈕，import_file 也會直接打開它。
// 打開前要先讓人挑的（例如簡報要保留原樣還是重新排）加上 ask:true：沒有人在看的時候（自動化、聊天附檔）只收進檔案櫃。
import { modules, isOn } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { toast } from '../../core/ui/overlay.mjs';

export const openersOf = (ext) => [...modules.values()].filter((m) => isOn(m.id)).flatMap((m) => m.opens || []).filter((o) => o.exts?.includes(ext));

let held = null;
/** 匯入頁載入時呼叫，拿得到檔案就直接讀 */
export const takeHanded = () => { const f = held; held = null; return f; };
const later = (ms) => new Promise((ok) => setTimeout(ok, ms));
/** 把檔案放到那一頁的拖放區，和使用者自己拖進去一樣 → 有沒有放成 */
function dropOn(file) {
  const el = document.querySelector('.cz-page button[class*="drop"], .cz-page [class*="-drop"]'); if (!el) return false;
  try { const d = new DataTransfer(); d.items.add(file); const e = new DragEvent('drop', { dataTransfer: d, bubbles: true, cancelable: true }); return !!e.dataTransfer?.files?.length && !el.dispatchEvent(e); } catch { return false; }
}
/** 帶著檔案去別人的匯入頁。那一頁會自己來拿最好；沒有就幫它放到拖放區，都不行才請使用者再選一次 */
export async function handTo(hash, file, hint) {
  held = file; go(hash); const drop = () => { if (held !== file) return true; if (!dropOn(file)) return false; held = null; return true; };
  for (let i = 0; i < 12; i++) { await later(150); if (held !== file) return; if (i > 1 && drop()) return; }
  if (held === file) { held = null; toast(hint, { ms: 6000 }); }
}
