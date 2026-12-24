// 收納盒聽得懂的話：問在哪、說放在哪、借出、還了、保固。
import { nowISO, today } from '../../core/time.mjs';
import { findPlace, lent, oneThing, places } from './data.mjs';
import { catOf, isRoom, pathOf, readPut, readWarranty, sayWarranty } from './words.mjs';

const tidy = (s) => String(s || '').replace(/^[：:，,\s《「『]+|[。．！!？?\s》」』]+$/g, '').replace(/^(?:我的|我們的|那個|這個|請問|幫我找|找一下)/, '').trim();
/** 像不像家裡的一個地方：記過的、房間、或名字裡有櫃子抽屜這種字 */
const isSpot = (s) => !!s && s.length < 16 && (isRoom(pathOf(s)[0]) || /[櫃箱盒架屜袋桌床包罐籃]|抽屜|層$/.test(s) || (places.all().length > 0 && !!findPlace(s)));

export function whereIs(t) {
  const s = t.trim(), m = /^(?:請問|幫我找(?:一下)?|找(?:一下)?)?(.{1,16}?)(?:到底)?(?:放|收|擺|藏|丟)?(?:到|在)(?:哪(?:裡|裏|邊|兒)?|什麼地方)(?:了|啊|呢|去)*[？?]?$/.exec(s) || /^(?:哪裡|哪裏)(?:有|找得到)(.{1,12}?)[？?]?$/.exec(s) || /^(?:幫我)?找(?:一下)?(?:我的)?(.{1,12}?)[？?]?$/.exec(s); if (!m) return null;
  const name = tidy(m[1]), own = name && oneThing(name); return name && (own || /放|收|擺|藏/.test(s) || /[在到]哪/.test(s)) ? { args: { name: own ? own.title : name }, score: own ? 0.95 : /^(?:幫我)?找/.test(s) ? 0.4 : 0.8 } : null;
}
export function put(t) { if (/冰箱|冷凍|冷藏|購物|清單|日曆|行事曆|待辦|哪|[？?]/.test(t)) return null; const m = readPut(t.trim()); return m && isSpot(m.where) && m.what.length < 60 ? { args: m, score: oneThing(m.what) ? 0.92 : 0.84 } : null; }
export function lend(t) {
  const s = t.trim(), a = /^(?:我)?(?:把|將)?(.{1,20}?)借給(?:了)?\s*(.{1,10}?)(?:了)?$/.exec(s), b = /^(?:我)?(?:跟|向)(.{1,10}?)借(?:了|來)?(?:一?[個本把台支張])?(.{1,20}?)$/.exec(s); if (/錢|元|塊|\d{3,}/.test(s)) return null;
  if (a) return { args: { name: tidy(a[1]), who: tidy(a[2]) }, score: 0.9 }; return b ? { args: { name: tidy(b[2]), who: tidy(b[1]), borrowed: true }, score: 0.88 } : null;
}
export function back(t) { const m = /^(?:.{0,6}?(?:把|將))?(.{1,20}?)(?:還(?:我|給我|回來|給他|了)+|拿回來)(?:了)?$/.exec(t.trim()), x = m && lent().find((y) => m[1].includes(y.title) || (m[1].length > 1 && y.title.includes(tidy(m[1])))); return x ? { args: { name: x.title }, score: 0.92 } : null; }
export const lentList = (t) => (/(?:借(?:出去|給別人|來)?的?(?:東西)?有(?:哪些|什麼)|(?:什麼|哪些)東西(?:借出去|借給)|誰(?:跟我)?借(?:了|走))/.test(t) ? { args: {}, score: 0.88 } : null);
/** 「洗衣機明年三月到期」：電器和 3C 說到期，指的就是保固；合約、月租、會員、放進冰箱的東西不是 */
function deviceDue(t) {
  if (/保固|過保|合約|方案|月租|訂閱|帳單|分期|貸款|會員|[費款券卡]/.test(t) || !/(?:到期|過期)了?[。．！!\s]*$/.test(t)) return null;
  const x = sayWarranty(t.replace(/(?=到期|過期)/, '保固'), nowISO()); return x && x.name.length < 12 && !/[放進在買換修拿送裡]|冰箱(?!$)/.test(x.name) && ['3c', 'appliance'].includes(catOf(x.name.split('的').pop())) ? x : null;
}
export function addWarranty(t) {
  const w = /\n/.test(t.trim()) && readWarranty(t, today()); if (w) return w.title ? { args: { name: w.title, until: w.until, ...(w.bought && { bought: w.bought }), ...(w.price && { price: w.price }) }, score: 0.86, why: '看起來是保固卡或購買證明' } : null;
  const x = sayWarranty(t, nowISO()) || deviceDue(t); if (!x) return null; const { ask, ...args } = x; return { args, score: 0.93, ...(ask && { ask: [{ field: 'until', type: 'date', text: `「${x.name}」保固到哪一天？` }] }) };
}
export function warranty(t) {
  const s = t.trim(), asks = /[嗎呢？?]|什麼時候|何時|多久|幾天|幾年|哪天|剩|過了沒|還在|快(?:要)?(?:到|過)|保固$/.test(s), m = /^(.{0,16}?)(?:的)?保固/.exec(s), name = asks && m && tidy(m[1]), own = name && oneThing(name);
  if (!own && name && /什麼時候|何時|多久|[幾哪]|剩|還有|過了沒|還在/.test(s) && !/[哪什][些麼]|東西|清單/.test(name)) return { args: { name }, score: 0.88 };   // 沒記過的也由這裡回答，不要跑去搜尋日程
  return own ? { args: { name: own.title }, score: 0.92 } : /(?:哪些|什麼)(?:東西)?.{0,3}(?:還在)?保固|保固(?:快到期|清單)/.test(s) ? { args: {}, score: 0.86 } : null;
}
// 「電腦壞了」「冷氣不冷了」：說的是東西。身體、心情、天氣、一句話帶到別的事的都不算
const BROKEN = '(?:又|突然|忽然|好像|居然|竟然|整個|已經|真的)*(?:壞掉|壞|故障|當機|掛掉|掛|燒壞|摔壞|漏水|漏電|沒反應|沒聲音|沒畫面|不能用|不能動|不冷|不熱|不涼|不動|不轉|不亮|不響|不通|打不開|開不了機|開不起來|充不了電|充不進電|不能充電|不會動|不會轉|有怪聲|怪怪的)', NOT_THING = /^(?:我|你|他|她|我們|今天|昨天|剛剛|最近|這|那|每|都|就|也|門|人)$|[心胃腸眼耳腳腰背牙肚頭](?:情|子|袋|睛|朵)?$|^手$|腦袋|頭腦|身體|心情|天氣|脾氣|關係|習慣|計畫|規矩|鞋|穿|網路|今天|昨天|明天|時候|事情|東西|什麼|哪/;
export function broke(t) {
  const s = t.trim().replace(/[。！!~～]+$/, '').replace(/^(?:芝芝|怎麼辦|糟了|完了|慘了|天啊)[，,\s]*/, '').replace(/[，,\s]*(?:怎麼辦|好煩|唉|嗚嗚?)$/, ''), m = new RegExp(`^(?:我(?:的|們)?|我?家裡?的?|公司的?)?(.{1,10}?)${BROKEN}(?:了|啦|囉)?$`).exec(s); if (!m || !/了|啦|囉|壞|故障|怪/.test(s)) return null;
  const name = m[1].replace(/(?:的|又|也|都)$/, '').trim(); return name.length > 1 && !NOT_THING.test(name) ? { args: { name, said: s }, score: 0.94 } : null;
}
