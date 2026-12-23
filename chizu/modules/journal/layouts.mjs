// 版型總表。每個版型是一個函式，給它風格和字體就排好一頁；排好的元素會存進那一頁，以後改了版型也不會動到寫過的日記。
import { kit, USES, SPANS } from './layouts/kit.mjs';
import { STYLES, styleOf, penFace } from './styles.mjs';
import { has } from '../../core/find.mjs';
import cream from './layouts/cream.mjs';
import taro from './layouts/taro.mjs';
import matcha from './layouts/matcha.mjs';
import berry from './layouts/berry.mjs';
import sea from './layouts/sea.mjs';
import caramel from './layouts/caramel.mjs';
import swiss from './layouts/swiss.mjs';
import glass from './layouts/glass.mjs';

const SETS = { cream, taro, matcha, berry, sea, caramel, swiss, glass };
export { USES, SPANS };
export const LAYOUTS = STYLES.flatMap((s) => SETS[s.id].map((l) => ({ ...l, id: `${s.id}.${l.id}`, style: s.id, paper: l.paper || s.paper, span: l.span || (['day', 'week', 'month', 'year'].includes(l.use) ? l.use : 'free') })));
const byId = new Map(LAYOUTS.map((l) => [l.id, l]));
export const layoutOf = (id) => byId.get(id) || null;
export const layoutsOf = (style, use) => LAYOUTS.filter((l) => l.style === style && (!use || l.use === use));
const named = Object.fromEntries([...SPANS, ...USES]), wordsOf = (l) => { const s = l.style && styleOf(l.style); return [l.name || l.title, named[l.use], named[l.span], s && s.name + s.sub, l.kw]; };
/** 打字找版型：名字、用途、頁幅、風格和相關的詞都算，名字對到的排前面。own：自己存的版型 */
export function findLayouts(q, own = []) { const all = [...own, ...LAYOUTS].filter((l) => has(wordsOf(l), q)), hit = (l) => +has(l.name || l.title, q); return all.sort((a, b) => hit(b) - hit(a)); }
/** 排好一頁（還沒有字）。font：自己固定用的字體，沒給就用風格的 */
export function makeElements(id, font) { const l = layoutOf(id) || LAYOUTS[0]; return l.make(kit(l.style, font ?? penFace(l.style))).filter(Boolean); }
export const blankPage = (id, more) => { const l = layoutOf(id) || LAYOUTS[0]; return { style: l.style, layout: l.id, paper: l.paper, elements: makeElements(l.id), ...more }; };
/** 換風格時，找同一種用途的版型 */
export const sameUse = (id, style) => { const l = layoutOf(id); return layoutsOf(style, l?.use)[0] || layoutsOf(style)[0]; };
export { styleOf };
