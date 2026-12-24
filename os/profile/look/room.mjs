// 一個聊天室的樣子：只在這裡換的（mine）、兩個人說好的（shared）、還在問的（ask）。聊天室（os/link/skin.mjs）和「聊天外觀」共用這一份。
import { cache, rpc } from '../../social/net.mjs';
import { mine as outfit, taste } from './mine.mjs';
import { of } from '../looks.mjs';

const store = cache('room-looks', 200000), subs = new Set(), NONE = { mine: {}, can: false, shared: null, ask: null }, KEEP = 60;
/** 手上有的；還沒問過也給一份空的，t 是 0 */
export const room = (id) => store.get()?.[id] || { ...NONE, t: 0 };
/** 上次問的時候，伺服器上是幾點：比這個早的進場不用再播 */
const clock = new Map(); export const asked = (id) => clock.get(id) || 0;
export const on = (fn) => { subs.add(fn); return () => subs.delete(fn); };
function take(id, { now, ...r }) {
  const all = { ...store.get() }, was = JSON.stringify({ ...room(id), t: 0 }), next = { ...NONE, ...r, t: Date.now() }; all[id] = next; clock.set(id, Date.parse(now) || 0);
  store.set(Object.fromEntries(Object.entries(all).sort((a, b) => b[1].t - a[1].t).slice(0, KEEP))); if (was !== JSON.stringify({ ...next, t: 0 })) for (const fn of [...subs]) fn(id); return next;
}
/** 伺服器剛給的一份（套用主題之後） */
export const got = (id, r) => take(id, r);
export const load = (id) => rpc('outfit_room', { p_room: id }).then((r) => take(id, r));
/** 只改這個聊天室：{ bubble, them, bg, acc }，null＝照平常的 */
export const save = (id, patch) => rpc('outfit_room', { p_room: id, p_patch: patch }).then((r) => take(id, r));
/** 兩個人用同一張：ask 問、yes 好、no 先不要、cancel 收回、off 各用各的 */
export const pair = (id, action, look = null) => rpc('backdrop', { p_room: id, p_action: action, p_look: look }).then((r) => take(id, r));

export const KEYS = ['bubble', 'them', 'bg', 'acc'], BARE = { bubble: null, them: null, bg: null, acc: null };
export const pick = (look) => Object.fromEntries(KEYS.filter((k) => look?.[k]).map((k) => [k, look[k]]));
/** 沒有「只換這裡」的時候是什麼樣子：兩個人說好的 → 我平常的 */
export const under = (r, base = outfit().look) => ({ ...pick(base), ...pick(r.shared?.look) });
/** 這個聊天室看起來的樣子。peer：私聊的對方；他自己挑了氣泡就用他的（我沒關掉的話） */
export function looks(id, peer) {
  const r = room(id), l = { ...under(r), ...pick(r.mine) }, theirs = r.shared?.look.bubble || (peer && taste().others && of(peer)?.bubble) || null; return theirs ? { ...l, them: theirs } : l;
}
