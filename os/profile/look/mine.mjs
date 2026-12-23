// 我自己的裝扮：伺服器一份、這台裝置一份。聊天室、裝扮、主題工坊都從這裡拿，換了大家一起換。
//   mine() 手上有的 { look, rev }；load() 問伺服器；save(要改的) 存；on(fn) 換了通知
// taste()：我想不想看別人的裝扮，跟著帳號走。
import { cache, prefs, rpc } from '../../social/net.mjs';
import { wearNow } from '../looks.mjs';

const store = cache('outfit', 80000), subs = new Set(), NONE = { look: {}, rev: 0 };
export const mine = () => store.get() || NONE;
export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
function take(r) { const old = mine(); store.set(r); if (old.rev !== r.rev || old === NONE) { wearNow(r.look, r.rev); for (const fn of [...subs]) fn(r.look); } return r; }
export const load = async () => take(await rpc('outfit'));
/** patch：{ frame, bubble, them, enter, pixel, bg, acc } 裡要改的幾樣，null＝拿掉 */
export const save = async (patch) => take(await rpc('outfit_set', { p_patch: patch }));
/** 主題套用之後伺服器直接給新的一份 */
export const got = (r) => (r?.look ? take(r) : r);

/** others：顯示別人的氣泡；enters：看別人的進場 */
export const taste = () => ({ others: true, enters: true, ...prefs.peek('skin', {}) });
export const setTaste = (patch) => prefs.set('skin', { ...taste(), ...patch });
