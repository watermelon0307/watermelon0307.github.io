// 自習室：大家照同一張時間表專注和休息。芝芝沒有伺服器，所以不會顯示誰在線上；
// 時間靠算的對齊，座位和今天的分鐘用「座位卡」互傳。整點自習室不用代碼，任何人打開都是同一個進度。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { shortId } from '../../core/id.mjs';
import { today, dateOf } from '../../core/time.mjs';
import { minutesOn } from '../../core/agenda.mjs';
import { FOLK, HATS } from '../../pixel/folk.mjs';
import { DESK, SCENES } from '../../pixel/scenes.mjs';
import { toCode, openCode, num, str, date } from '../habits/code.mjs';
import { me } from './stage.mjs';
import { allSessions } from './yard.mjs';

export { phaseAt } from './hall-time.mjs';
export const OPEN = [{ id: 'open25', title: '整點 25', start: 0, focus: 25, rest: 5, scene: 'rain' }, { id: 'open50', title: '整點 50', start: 0, focus: 50, rest: 10, scene: 'cafe' }, { id: 'open90', title: '雙數整點 90', start: 0, focus: 90, rest: 30, scene: 'star' }].map((r) => ({ ...r, open: true }));
export const rooms = () => store.all('focusroom').sort((a, b) => b.createdAt.localeCompare(a.createdAt));
export const roomOf = (id) => OPEN.find((r) => r.id === id) || (store.get(id)?.kind === 'focusroom' && !store.get(id).deletedAt ? store.get(id) : null);
/** 計時要帶著走的那幾欄 */
export const timeOfRoom = (r) => ({ id: r.id, ...(r.rid && { rid: r.rid }), start: r.start, focus: r.focus, rest: r.rest, ...(r.long && { long: r.long, every: r.every || 4 }) });
export const SEATS = [-72, -36, 0, 36, 72];
// 整點自習室沒有物件可存，自己的座位放設定
const own = (r) => (r.open ? settings.get('focus.seat.' + r.id, {}) : r.me || {});
export const mine = (r) => ({ seat: 2, desk: 'mug', share: true, ...own(r) });
export const setMine = (r, p) => (r.open ? settings.set('focus.seat.' + r.id, { ...own(r), ...p }) : store.update(r.id, { me: { ...own(r), ...p } }, { keepTime: true, label: '換座位' }));
export const myName = () => settings.get('habits.me', '') || '';
export const create = (o) => { const t = new Date(); t.setMinutes(Math.floor(t.getMinutes() / 5) * 5, 0, 0); return store.create('focusroom', { rid: shortId() + shortId(), title: o.title, focus: o.focus, rest: o.rest, long: o.long || null, every: 4, scene: o.scene, start: +t, host: true, solo: !!o.solo, cards: [], me: {} }, { label: `開了「${o.title}」` }); };
export const restart = (r) => { const t = new Date(); t.setSeconds(0, 0); return store.update(r.id, { start: +t }, { label: '重新開始時間表' }); };

// ── 代碼 ──
const APP = 'FOCUSISLAND', clean = (o) => { const title = str(o.title, 30).trim(); if (!title || !/^[\w-]{4,40}$/.test(o.rid)) throw new Error('代碼不完整，請對方再複製一次'); return { rid: o.rid, title, start: num(o.start, 0, 4e12), focus: Math.round(num(o.focus, 5, 180, 25)), rest: Math.round(num(o.rest, 1, 60, 5)), long: o.long ? Math.round(num(o.long, 1, 60, 15)) : null, every: 4, scene: Object.hasOwn(SCENES, o.scene) ? o.scene : 'rain' }; };
const base = (r) => ({ rid: r.rid, title: r.title, start: r.start, focus: r.focus, rest: r.rest, long: r.long || 0, scene: r.scene });
/** 我在這間今天做的分鐘 */
export const todayIn = (r) => Math.round(allSessions().filter((s) => s.room === (r.rid || r.id) && dateOf(s.startAt) === today()).reduce((n, s) => n + s.minutes, 0));
const allIn = (r) => Math.round(allSessions().filter((s) => s.room === (r.rid || r.id)).reduce((n, s) => n + s.minutes, 0));
export function cardOf(r) { const m = me(), x = mine(r); return { by: myName(), who: m.who, hat: m.hat, seat: x.seat, desk: x.desk, on: today(), say: x.sayOn === today() ? x.say || '' : '', ...(x.share && { min: minutesOn(), sum: allIn(r) }) }; }
export const invite = (r) => toCode('ROOM', { v: 1, ...base(r), card: cardOf(r) }, APP);
export const seatCode = (r) => toCode('SEAT', { v: 1, rid: r.rid, card: cardOf(r) }, APP);
const readCard = (c) => { if (!c || typeof c !== 'object') return null; const by = str(c.by, 12).trim(); return by ? { by, who: Object.hasOwn(FOLK, c.who) ? c.who : 'sprout', hat: Object.hasOwn(HATS, c.hat) ? c.hat : '', seat: Math.round(num(c.seat, 0, SEATS.length - 1, 0)), desk: Object.hasOwn(DESK, c.desk) ? c.desk : '', on: date(c.on) ? c.on : today(), say: str(c.say, 24), ...(Number.isFinite(c.min) && { min: Math.round(num(c.min, 0, 1440)), sum: Math.round(num(c.sum, 0, 1e6)) }) } : null; };
/** 收下代碼：邀請碼會加入房間，座位卡更新那個人。回傳 { room, card, fresh } */
export function take(text) {
  const { type, o } = openCode(text, APP), card = readCard(o.card); let r = rooms().find((x) => x.rid === o.rid), fresh = false; if (type !== 'ROOM' && type !== 'SEAT') throw new Error('這不是自習室的代碼');
  if (type === 'ROOM') { const b = clean(o); if (!r) { fresh = true; r = store.create('focusroom', { ...b, host: false, solo: false, cards: [], me: { seat: card ? (card.seat + 1) % SEATS.length : 2 } }, { label: `加入「${b.title}」` }); } else if (!r.host) store.update(r.id, b, { label: `更新「${b.title}」` }); } else if (!r) throw new Error('還沒加入這間，請對方傳邀請碼');
  if (card && card.by !== myName()) store.update(r.id, { cards: [...(store.peek(r.id).cards || []).filter((c) => c.by !== card.by), card].slice(-12) }, { label: `${card.by}的座位卡` }); return { room: store.peek(r.id), card, fresh };
}
/** 坐在畫面裡的人：自己，加上收到卡片的朋友（同一個位子就往旁邊挪） */
export function seated(r) { const x = mine(r), used = new Set([x.seat]), out = [{ ...me(), seat: x.seat, desk: x.desk, say: x.sayOn === today() ? x.say : '', self: true, name: myName() || '我' }]; for (const c of (r.cards || []).slice().reverse()) { let s = c.seat; for (let i = 0; i < SEATS.length && used.has(s); i++) s = (s + 1) % SEATS.length; if (used.has(s)) continue; used.add(s); out.push({ who: c.who, hat: c.hat, seat: s, desk: c.desk, name: c.by, say: c.on === today() ? c.say : '', min: c.on === today() ? c.min : null }); } return out; }
/** 一起累積的分鐘，解鎖房間的裝飾 */
export const UNLOCK = [[60, 'flowers', -104], [300, 'lamp', 104], [900, 'books', -90], [1800, 'telescope', 92]];
export const together = (r) => allIn(r) + (r.cards || []).reduce((n, c) => n + (c.sum || 0), 0);
export const MOOD = ['加油', '喝口水', '好睏', '做到了', '等等見', '下次一起'];

