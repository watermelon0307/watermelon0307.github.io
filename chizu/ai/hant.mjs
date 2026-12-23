// 打簡體也要聽得懂。各工具的規則都用繁體寫，所以先把這一句換成繁體去比對（一個字對一個字，長度不變），
// 比對完再把標題、內容換回原本打的字：記下來的永遠是你寫的樣子。
import { warmFind } from '../core/find.mjs';

let kit = null;
// 繁體字典裡也有、但平常寫繁體不會用到的字形：整句只有這些字（复原、听歌）也算簡體
const MOSTLY = /[价优胜吨涂侄宁岭厂复怜怀据扰极构机柜气洁异痒确种网圣与庄万触赶适离惊体党听么]/;
const load = () => (kit ||= Promise.all([import('../text/hans.mjs'), import('../text/hant.mjs'), warmFind()]).then(([a, b]) => ({ isHans: a.isHansOnly, toHant: b.toHant }), (e) => { kit = null; throw e; }));

/** 純函式：original 是原句，hant 是同長度的繁體。回傳把任何值（文字、清單、物件）換回原字的函式 */
export function giveBack(original, hant) {
  const one = (v) => {
    const i = hant.indexOf(v); if (i >= 0) return original.slice(i, i + v.length);
    let at = 0, out = ''; for (let k = 0; k < v.length; k++) { const j = hant.indexOf(v[k], at); if (j < 0) return v; out += original[j]; at = j + 1; } return out;   // 中間拿掉過字的（去掉「幫我」之類），照順序對回去
  };
  const walk = (v, schema) => (typeof v === 'string' ? (!v || schema?.enum ? v : one(v)) : Array.isArray(v) ? v.map((x) => walk(x, schema?.items)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x, schema?.properties?.[k])])) : v);
  return walk;
}
/** → { text: 拿去比對的繁體, back(值, 參數格式) }。本來就是繁體的句子原樣回來 */
export async function understood(text) {
  const s = String(text ?? ''), same = { text: s, back: (v) => v }; if (!/[\u4e00-\u9fff]/.test(s)) return same;
  let k; try { k = await load(); } catch { return same; }
  if (!MOSTLY.test(s) && !Array.from(s).some(k.isHans)) return same;
  // 先連兩岸說法一起換（打开设置 → 打開設定），長度變了就只換字，再不行就一個字一個字換
  const h = [() => k.toHant(s, { words: true }), () => k.toHant(s), () => Array.from(s, (c) => k.toHant(c)).join('')].reduce((o, f) => (o?.length === s.length ? o : f()), null);
  return h === s || h.length !== s.length ? same : { text: h, back: giveBack(s, h) };
}
