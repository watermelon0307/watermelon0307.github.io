// 檔案交給別的功能：誰能打開這種檔案、怎麼交過去。
// 別的模組在 defineModule 裡寫 opens:[{ title, icon, exts:['epub'], run:({ id, objId, name })→'#/reader/…' }]，這裡就會多一顆按鈕，import_file 也會直接打開它。
import { modules, isOn } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { toast } from '../../core/ui/overlay.mjs';

export const openersOf = (ext) => [...modules.values()].filter((m) => isOn(m.id)).flatMap((m) => m.opens || []).filter((o) => o.exts?.includes(ext));

let held = null;
/** 匯入頁載入時呼叫，拿得到檔案就直接讀 */
export const takeHanded = () => { const f = held; held = null; return f; };
/** 帶著檔案去別人的匯入頁。那一頁沒有來拿，就請使用者在那裡選同一個檔案 */
export function handTo(hash, file, hint) { held = file; go(hash); setTimeout(() => { if (held === file) { held = null; toast(hint, { ms: 6000 }); } }, 1600); }
