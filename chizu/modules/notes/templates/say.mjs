// 「把這篇筆記變成模板」「把會議紀錄存成模板，叫週會」：筆記中心和模板工坊的 save_template 用同一份聽法
import { noteArg } from '../which.mjs';

const SAVE = /^(?:請|麻煩|幫我)*(?:把|將|用|拿)?(.{0,40}?)(?:變成|存成|做成|轉成|改成|當成|設成|存為)(?:一?[個份])?(?:我的)?(?:筆記)?的?(?:模板|範本|樣板)(?:[，,\s]*(?:叫做?|名稱(?:是|叫))[「『\s]*(.{1,30}?)[」』]?)?[。！]?$/;
/** 句子 → { what: 哪一個, name: 新的名稱 }；不是這種句子就 null */
export const readSave = (s) => { const m = SAVE.exec(String(s).trim()); return m && { what: m[1].trim(), name: m[2] || '' }; };
/** field、nameField：各自的工具怎麼叫這兩個參數 */
export async function sayNote(s, ctx, field = 'note', nameField = 'name') {
  const r = readSave(s); if (!r || /(?:簡報|文件|流程|表單)$/.test(r.what)) return null;
  const got = await noteArg(r.what, field, ctx, '存成模板的是'); return got && { ...got, args: { ...got.args, ...(r.name && { [nameField]: r.name }) }, score: 0.93 };
}
