// 檔案的用途與狀態。每個檔案各選一個，存在那個檔案自己的 fileUse、fileState 欄位，不和自己打的標籤混在一起。
// 現成的選項可以增減改名；改了名字，用到的檔案跟著改。
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { foldText } from '../../core/find.mjs';

export const LABELS = {
  state: { name: '狀態', field: 'fileState', icon: 'circle-dashed', base: ['待處理', '進行中', '已完成', '已過期'] },
  use: { name: '用途', field: 'fileUse', icon: 'shapes', base: ['參考', '素材', '成品', '文件', '憑證', '備份'] }
};
// 講話時不一定照選項的字講
const ALSO = [[/^(?:還沒|還沒有|未|沒|要|待)處理(?:好|完)?$/, '待處理'], [/^(?:處理中|正在做|在做|正在處理|做到一半)$/, '進行中'], [/^(?:完成|完成了|做完|做完了|做好了?|處理好了?|處理完了?|結束)$/, '已完成'], [/^(?:過期|過期了|到期|失效)$/, '已過期']];
const key = (f) => `files.${f}s`;
export const optionsOf = (f) => settings.get(key(f), null) || LABELS[f].base;
/** 這幾個字說的是不是現成的選項；only 只看其中一種 → { f, v } 或 null */
export function labelNamed(text, only) {
  const t = foldText(text).trim(), said = ALSO.find(([re]) => re.test(String(text).trim()))?.[1];
  for (const f of only ? [only] : ['state', 'use']) { const v = optionsOf(f).find((x) => foldText(x) === t) || optionsOf(f).find((x) => x === said); if (v) return { f, v }; } return null;
}
const having = (f, v) => store.all('media').filter((o) => o[LABELS[f].field] === v);
export const countOf = (f, v) => having(f, v).length;

export function addOption(f, v) { const l = optionsOf(f), t = v.trim(); if (t && !l.includes(t)) settings.set(key(f), [...l, t]); }
// 選項在設定裡，檔案在資料庫裡，復原要兩邊一起回來 → 復原用的步驟 id
function edit(f, list, from, to, label) {
  const old = settings.peek(key(f), null), files = having(f, from); let step = null; if (files.length) { store.tx(label, () => files.forEach((o) => store.update(o.id, { [LABELS[f].field]: to }))); step = store.lastTx; }
  settings.set(key(f), list); return store.addUndo(label, () => { if (step) store.undoStep(step); settings.set(key(f), old ?? undefined); });
}
/** 改名；已經有同名的就併成一個 */
export function renameOption(f, from, to) { const t = to.trim(); if (!t || t === from) return null; return edit(f, [...new Set(optionsOf(f).map((x) => (x === from ? t : x)))], from, t, `把「${from}」改成「${t}」`); }
/** 拿掉一個選項，標了它的檔案就變成沒有標 */
export const dropOption = (f, v) => edit(f, optionsOf(f).filter((x) => x !== v), v, null, `拿掉「${v}」`);
