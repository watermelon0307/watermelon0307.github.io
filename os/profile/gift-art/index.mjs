// 禮物的圖：每一張都是自己畫的 SVG，用到才組、組過就留著，放進 <img>。
// 編號跟伺服器的型錄（20270323_warmth_link_gifts.sql）一樣。這裡沒有別人給的內容，所以不必消毒。
import * as small from './small.mjs';
import * as table from './table.mjs';
import * as warm from './warm.mjs';
import * as fine from './fine.mjs';
import * as season from './season.mjs';
import { PAPERS, RIBBONS, parcel, ribbon, tile, board, crease } from './wrap.mjs';

export { PAPERS, RIBBONS };
export const ART = Object.assign({}, small, table, warm, fine, season);
const made = new Map();
/** 同一張圖只做一次網址。blob 比 data 短很多，四十件禮物的頁面才不會拖著幾百 KB 的屬性 */
const url = (key, draw) => { if (!made.has(key)) made.set(key, URL.createObjectURL(new Blob([draw()], { type: 'image/svg+xml' }))); return made.get(key); };
/** 一件禮物。沒看過的編號（比較新的版本才有）畫成一包牛皮紙 */
export const artURL = (id) => (Object.hasOwn(ART, id) ? url('a:' + id, ART[id]) : parcelURL('kraft'));
export const parcelURL = (paper) => url('p:' + paper, () => parcel(paper));
export const ribbonURL = (id) => url('r:' + id, () => ribbon(id));
export const paperURL = (paper) => url('t:' + paper, () => tile(paper));
export const boardURL = () => url('b', board);
export const creaseURL = (night) => url('c' + !!night, () => crease(night));
/** 'kraft-twine' → ['kraft', 'twine']；看不懂的一律牛皮紙麻繩 */
export const wrapOf = (wrap) => { const [p, r] = String(wrap || '').split('-'); return [Object.hasOwn(PAPERS, p) ? p : 'kraft', Object.hasOwn(RIBBONS, r) ? r : 'twine']; };
