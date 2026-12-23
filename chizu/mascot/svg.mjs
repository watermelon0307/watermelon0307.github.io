// 靜態 SVG 字串：不需要瀏覽器，匯出、列印、寄信、測試都能用。
import { draw, STATES } from './poses.mjs';
import { drawFace, FACE_BOX, MOOD_LIST } from './small.mjs';
import { drawProp, PROPS } from './props.mjs';
import { HATS } from './hats.mjs';
import { OUTFITS } from './outfits.mjs';
import { COATS } from './coats.mjs';

export const BOX = '20 24 200 200';
const WIDE = '8 4 224 224';                                                        // 匯出的圖留一點邊，高帽子才不會被切到
// 線的粗細跟著大小走：很小的時候粗一點才看得到，放很大的時候細一點才秀氣
export const thick = (size, base = 130) => Math.round((size > 200 && base > 100 ? Math.max(0.82, 1 - (size - 200) / 700) : Math.max(1, Math.min(1.75, base / size))) * 100) / 100;
let n = 0; export const newId = () => 'czm' + (++n).toString(36);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);         // 標題可能是使用者寫的字
const wrap = (box, size, body, title) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${box}"${title ? ` role="img" aria-label="${esc(title)}"` : ' aria-hidden="true"'}>${body}</svg>`;
// opts：{ state, size, hat, outfit, coat, title }；face:true 只畫臉（state 當心情用），prop:'名稱' 畫小插圖
export function chizuSVG({ state = 'idle', size = 240, hat = 'plain', outfit = 'none', coat = 'cream', title = '芝芝', face = false, prop = null } = {}) {
  if (prop) return wrap('0 0 96 96', size, drawProp(prop, thick(size, 72)), PROPS[prop]);
  return face ? wrap(FACE_BOX, size, drawFace({ size, mood: state, hat, coat, id: newId() }), title) : wrap(WIDE, size, draw({ state, hat, outfit, coat, id: newId(), k: thick(size) }), title);
}
const names = (o) => Object.assign(Object.create(null), Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v.name || v])));
export const HAT_NAMES = names(HATS), OUTFIT_NAMES = names(OUTFITS), COAT_NAMES = names(COATS), PROP_NAMES = PROPS;
export const STATE_NAMES = { __proto__: null, idle: '待機', rest: '休息', read: '閱讀', work: '工作', cheese: '吃起司', music: '聽歌', create: '創作', remind: '提醒', think: '思考', happy: '開心', oops: '糟糕', wave: '打招呼', run: '跑流程', walk: '散步', done: '完成', fail: '斷線了', wait: '等待', hang: '被拎起來', peek: '探頭' };
export { STATES, MOOD_LIST };
