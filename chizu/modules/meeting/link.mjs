// 手機加入：每一支手機和開會的這台直接連線（sync/peer.mjs），沒有伺服器。資料只存在開會的這台，手機上不留。
// 手機看得到：現在談什麼、剩多久、開著的投票、有沒有在錄音。手機可以：投票、匿名提問、要求停止錄音。
import { effect, signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { addAsk } from './ask.mjs';
import { change } from './data.mjs';
import { castVote, currentOf, leftOf, pollsOf, stateOf, upNext } from './logic.mjs';
import { recOf, stopTalk } from './talk.mjs';

export const room = signal({ id: null, list: [] });
const send = (ch, x) => { try { if (ch.readyState === 'open') ch.send(JSON.stringify(x)); } catch { /* 剛好斷線，下面的 close 會收 */ } };
/** 給手機看的那一份。剩多久用「還有幾毫秒」傳，兩台的時鐘不一樣也不會錯 */
export function snapshot(m, now = Date.now()) {
  if (stateOf(m) !== 'live') return { t: 'end' }; const cur = currentOf(m), rec = recOf(m);
  return { t: 'now', title: titleOf(m), item: cur && { title: cur.title, left: leftOf(m, cur, now), run: !!m.clock?.since }, next: upNext(m)?.title || '', rec: !!rec && rec.state !== 'saving', polls: pollsOf(m).filter((p) => p.open).map(({ id, q, options, multi }) => ({ id, q, options, multi: !!multi })) };
}
let off = null;
function tellAll() { const { id, list } = room.value, m = id && store.get(id); if (!m || !list.length) return; const x = m.deletedAt ? { t: 'end' } : snapshot(m); for (const g of list) send(g.ch, x); if (x.t === 'end') setTimeout(() => list.forEach((g) => g.close()), 400); }
/** 手機送來的都當成不可信：只認得這三件事，長度和選項都再檢查一次 */
export function hear(id, data, seat) {
  let x; try { x = JSON.parse(String(data).slice(0, 4000)); } catch { return; } const m = store.peek(id); if (!m || stateOf(m) !== 'live') return;
  if (x.t === 'vote') change(id, 'polls', String(x.p), (p) => castVote(p, Array.isArray(x.o) ? x.o.map(String) : [], 'p' + String(x.k || '').slice(0, 16)), '投票', { undo: false });
  else if (x.t === 'ask' && seat.asked < 30 && addAsk(id, x.text)) seat.asked++;
  else if (x.t === 'stop') stopTalk(id, null, true);
}
export function seat(id, ch, close) {
  const me = { ch, close, asked: 0 }, leave = () => { room.value = { ...room.peek(), list: room.peek().list.filter((g) => g !== me) }; close(); if (!room.peek().list.length) { off?.(); off = null; } };
  if (room.peek().id !== id) room.peek().list.forEach((g) => g.close()); room.value = { id, list: [...(room.peek().id === id ? room.peek().list : []), me] };
  ch.onmessage = (e) => hear(id, e.data, me); ch.addEventListener('close', leave); off ||= effect(tellAll); return me;
}
