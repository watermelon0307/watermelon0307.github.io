// 工具的實作：芝芝、自動化、語音都叫得到，畫面上的開關也走同一份設定。
import { HAT_NAMES, OUTFIT_NAMES, COAT_NAMES, STATE_NAMES, checkHoliday, skipHoliday, lookNow } from '../../mascot/index.mjs';
import { cheer } from '../../mascot/doing.mjs';
import { settings } from '../../core/settings.mjs';
import { NATURES, SIZE_LIST, SIZES, put, remember, putBack, isOn, sets, wear, allTouch } from './pet.mjs';

// 名稱或代號都收；對不上就說有哪些可以選
function idOf(names, v, what) { if (v == null || v === '') return undefined; const s = String(v).trim(), hit = names[s] ? s : Object.keys(names).find((k) => names[k] === s) || Object.keys(names).find((k) => names[k].includes(s) || s.includes(names[k])); if (!hit) throw new Error(`沒有「${s}」這種${what}。可以選：${Object.values(names).join('、')}`); return hit; }
const DO = { idle: '坐好', rest: '去睡一下', read: '開始看書', work: '開始工作', cheese: '開始吃起司', music: '開始聽歌', create: '開始畫畫', remind: '拿起日曆', think: '在想事情', happy: '跳起來', oops: '跌了一跤', wave: '揮揮手', run: '跑起來', walk: '走一走', done: '舉起打勾的牌子', fail: '拿著斷掉的線', wait: '等一下', hang: '被拎起來', peek: '探出頭' };
const natureNames = Object.fromEntries(NATURES.map((n) => [n.v, n.label])), sizeNames = Object.fromEntries(SIZE_LIST.map((n) => [n.v, n.label]));
export function read(a) { return { hat: idOf(HAT_NAMES, a.hat, '帽子'), outfit: idOf(OUTFIT_NAMES, a.outfit, '衣服'), coat: idOf(COAT_NAMES, a.coat, '毛色'), state: idOf(STATE_NAMES, a.state, '動作'), size: idOf(sizeNames, a.size, '大小'), nature: idOf(natureNames, a.nature, '個性') }; }
export function say(a, r = read(a)) {
  return [a.set && `換上「${a.set}」`, r.hat && (r.hat === 'none' ? '不戴帽子' : `戴上${HAT_NAMES[r.hat]}${/帽/.test(HAT_NAMES[r.hat]) ? '' : '帽'}`), r.outfit && (r.outfit === 'none' ? '不穿衣服' : `穿上${OUTFIT_NAMES[r.outfit]}`), r.coat && `變成${COAT_NAMES[r.coat]}色`, r.size && `大小改成${sizeNames[r.size]}`, r.nature && `個性改成${natureNames[r.nature]}`, a.quiet === true && '不再有互動', a.quiet === false && '恢復互動', r.state && DO[r.state], a.show === false && '回房間', a.show === true && '到桌面上'].filter(Boolean);
}
export async function setMascot(a) {
  const r = read(a), words = say(a, r); if (!words.length) throw new Error('要芝芝做什麼呢？例如「芝芝戴貝雷帽」「叫芝芝出來」「讓芝芝去睡覺」。'); const old = remember(); await checkHoliday();
  if (a.set) { const s = sets().find((x) => x.title === a.set) || sets().find((x) => x.title.includes(a.set)); if (!s) throw new Error(sets().length ? `沒有叫「${a.set}」的搭配。現在有：${sets().map((x) => x.title).join('、')}` : '還沒有存過搭配。在芝芝的房間按「存下這一套」就有了。'); wear(s); }
  if (r.hat || r.outfit || r.coat) { put('look', { ...settings.peek('mascot.look', {}), ...(r.hat && { hat: r.hat }), ...(r.outfit && { outfit: r.outfit }), ...(r.coat && { coat: r.coat }) }); put('body', null); }
  if (r.hat) skipHoliday();                                                          // 指定了帽子：這次節日就照使用者的
  if (r.size && SIZES[r.size]) put('size', r.size); if (r.nature) put('nature', r.nature); if (a.quiet !== undefined) allTouch(!a.quiet);
  if (a.show !== undefined) put('on', !!a.show); else if (r.state && !isOn()) put('on', true); if (r.state && a.show !== false) cheer(r.state, { ms: (a.seconds ? Math.max(1, Math.min(3600, a.seconds)) : r.state === 'rest' ? 600 : 12) * 1000 });
  return { message: `芝芝${words.join('、')}`, data: { on: isOn(), ...lookNow() }, open: '#/mascot', undo: () => putBack(old) };
}
