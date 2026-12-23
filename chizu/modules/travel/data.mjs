// 旅行的資料：trips 一趟一本、stops 要去的地方、tickets 票券。
// 有寫時間的地方，時間和名稱以日程那一筆為準（只有一份）：在日曆改了，這裡也跟著；沒寫時間的只在這裡。
import { isoToZoned } from '../../cal/tz.mjs';
import { calTz, fromDraft } from '../../core/agenda.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { addDays, addMinutes, diffDays, today } from '../../core/time.mjs';
import { defineBook, field, option } from '../home/life/book.mjs';
import { uid } from '../home/life/kit.mjs';
import { COUNTRY, draftPack, daysOfTrip, mergePack, phase, portOf, portTz, sortDay, zoneOf } from './facts.mjs';

export const TICKETS = [{ v: 'flight', label: '飛機', icon: 'plane' }, { v: 'train', label: '火車', icon: 'train-front' }, { v: 'stay', label: '住宿', icon: 'bed-double' }, { v: 'show', label: '門票', icon: 'ticket' }, { v: 'bus', label: '巴士', icon: 'bus' }, { v: 'ship', label: '船', icon: 'ship' }, { v: 'car', label: '租車', icon: 'car' }];
export const typeOf = (v) => TICKETS.find((x) => x.v === v) || TICKETS[3];
export const TONES = ['sea', 'matcha', 'strawberry', 'caramel', 'taro', 'cheese'];
export const trips = defineBook({ system: 'travel', part: 'trip', title: '旅行', icon: 'luggage', color: 'sea', fields: [field('start', '出發', 'date'), field('end', '回來', 'date'), field('place', '去哪裡', 'text'), field('budget', '預算', 'number'), field('currency', '當地的錢', 'text')] });
export const stops = defineBook({ system: 'travel', part: 'stop', title: '旅行的地方', icon: 'map-pin', color: 'sea', fields: [field('tripId', '哪一趟', 'text', { hidden: true }), field('date', '哪天', 'date'), field('at', '幾點', 'text'), field('done', '去過了', 'checkbox'), field('note', '備註', 'longtext')] });
export const tickets = defineBook({ system: 'travel', part: 'ticket', title: '票券', icon: 'ticket', color: 'caramel', fields: [field('tripId', '哪一趟', 'text', { hidden: true }), field('type', '種類', 'select', { options: TICKETS.map((x) => option(x.v, x.label)) }), field('date', '哪天', 'date'), field('at', '幾點', 'text'), field('from', '從', 'text'), field('to', '到', 'text'), field('toDate', '到哪天', 'date'), field('toAt', '到幾點', 'text'), field('code', '訂位代號', 'text'), field('price', '價錢', 'number')] });

// ── 一趟 ──
export const toneOf = (t) => (TONES.includes(t?.color) ? t.color : 'sea');
export const homeZone = () => { const x = settings.peek('cal.travel', {}); return (x.on && x.home) || calTz(); };
export const tzOf = (t) => zoneOf(t?.spots?.[0]) || homeZone();
export const isoOf = (t) => t?.spots?.find((s) => s.iso)?.iso || null;
export const abroad = (t) => !!isoOf(t) && isoOf(t) !== (settings.peek('travel.homeIso', '') || 'TW');
export const currencyOf = (t) => t.currency || COUNTRY[isoOf(t)]?.cur || 'TWD';
export const daysLeft = (t) => diffDays(today(), t.start);
const RANK = { now: 0, ahead: 1, wish: 2, past: 3 };
/** 正在玩的、快出發的、想去的、去過的 */
export function allTrips() { const day = today(); return trips.all().map((t) => ({ t, on: phase(t, day) })).sort((a, b) => RANK[a.on] - RANK[b.on] || (a.on === 'past' ? (a.t.end < b.t.end ? 1 : -1) : (a.t.start || a.t.createdAt) < (b.t.start || b.t.createdAt) ? -1 : 1)); }
export const nextTrip = () => allTrips().find((x) => x.on === 'now' || x.on === 'ahead')?.t || null;
export function oneTrip(name) { const n = String(name || '').trim(), all = allTrips().map((x) => x.t); if (!n) return nextTrip() || all[0] || null; const hit = (t) => t.title === n || t.place === n; return all.find(hit) || all.find((t) => t.title.includes(n) || n.includes(t.title) || (t.place && (t.place.includes(n) || n.includes(t.place))) || t.spots?.some((s) => n.includes(s.name))) || null; }

/** 日程上那一條整天的「京都」 */
function mirrorTrip(t, sample) {
  const old = t.eventId && store.peek(t.eventId), live = old && !old.deletedAt; if (!t.start) { if (live) store.remove([old.id]); return; }
  const data = { ...fromDraft({ kind: 'event', title: t.title, date: t.start, endDate: t.end, allDay: true, category: 'fun', location: (t.spots || []).map((s) => s.name).join('、') }).data, icon: 'luggage', tripId: t.id, links: [{ to: t.id, rel: '旅行' }], ...(sample && { sample: true }) };
  if (live) store.update(old.id, { title: data.title, startAt: data.startAt, endAt: data.endAt, location: data.location }); else trips.save(t.id, { eventId: store.create('event', data).id });
}
export const addTrip = (d, { sample, label } = {}) => store.tx(label || `開一本「${d.title}」`, () => { const t = trips.add({ color: TONES[trips.all().length % TONES.length], icon: 'luggage', purpose: [], spots: [], pack: [], place: (d.spots || []).map((s) => s.name).join('、'), ...d, end: d.start ? d.end || d.start : null }, { sample }); mirrorTrip(t, sample); return trips.peek(t.id); });
/** 改日期時，move 讓每天的行程和票一起往前往後移 */
export const saveTrip = (id, d, { move } = {}) => store.tx(`修改「${d.title || trips.peek(id).title}」`, () => {
  const old = trips.peek(id), t = trips.save(id, { ...d, ...(d.spots && { place: d.spots.map((s) => s.name).join('、') }) }), by = move && old.start && t.start ? diffDays(old.start, t.start) : 0;
  if (by) { for (const s of stopsOf(id)) if (s.date) saveStop(id, s.id, { ...s, date: addDays(s.date, by) }); for (const k of ticketsOf(id)) if (k.date) saveTicket(id, k.id, { ...k, date: addDays(k.date, by), toDate: k.toDate && addDays(k.toDate, by) }); }
  mirrorTrip(trips.peek(id)); return trips.peek(id);
});
export const dropTrip = (id) => store.tx(`刪除「${trips.peek(id).title}」`, () => { const t = trips.peek(id), mine = [...stopsOf(id), ...ticketsOf(id)], events = [t.eventId, ...mine.map((x) => x.eventId)].filter((e) => e && store.peek(e) && !store.peek(e).deletedAt); store.remove([id, ...mine.map((x) => x.id), ...events]); });
/** 日程那一條被拖到別的日期了：回傳新的日期，問過才跟著改 */
export function movedInCalendar(t) { const e = t.eventId && store.get(t.eventId); if (!e || e.deletedAt || !t.start) return null; const a = String(e.startAt).slice(0, 10), b = String(e.endAt || e.startAt).slice(0, 10); return a !== t.start || b !== t.end ? { start: a, end: b } : null; }

// ── 要去的地方 ──
function flat(s) {
  const e = s.eventId && store.get(s.eventId); if (!e || e.deletedAt) return s.at ? { ...s, at: null, eventId: null } : s; const tz = e.timezone || calTz(), a = isoToZoned(e.startAt, tz), b = e.endAt && isoToZoned(e.endAt, tz);
  return { ...s, title: e.title, date: a.date, at: e.allDay ? null : a.time, stay: e.allDay || !b?.time ? null : Math.max(0, Math.round((Date.parse(e.endAt) - Date.parse(e.startAt)) / 60000)) };
}
const OF = (book) => { const memo = new Map(); return (id) => { const all = book.all(); let m = memo.get('at') === all ? memo.get('by') : null; if (!m) { m = new Map(); for (const x of all) { if (!m.has(x.tripId)) m.set(x.tripId, []); m.get(x.tripId).push(x); } memo.set('at', all); memo.set('by', m); } return m.get(id) || []; }; };
const stopsIn = OF(stops), ticketsIn = OF(tickets);
export const stopsOf = (id) => stopsIn(id).map(flat);
export const stopsOn = (id, date) => sortDay(stopsOf(id).filter((s) => (s.date || null) === date));
export const oneStop = (id) => { const s = stops.peek(id); return s && flat(s); };
const alive = (id) => { const e = id && store.peek(id); return e && !e.deletedAt ? e : null; };
export const saveStop = (tripId, id, d, { sample, label } = {}) => {
  const t = trips.peek(tripId), old = id && stops.peek(id); if (!t) throw new Error('找不到這一趟旅行。'); if (!d.title?.trim()) throw new Error('寫一下要去哪裡。');
  return store.tx(label || (old ? `修改「${d.title}」` : `加入「${d.title}」`), () => {
    const row = { title: d.title.trim(), icon: 'map-pin', tripId, date: d.date || null, at: d.date ? d.at || null : null, stay: d.stay || null, note: d.note || '', spot: d.spot || null, done: !!d.done, photos: d.photos || [], order: d.order ?? old?.order ?? stopsIn(tripId).filter((s) => s.date === (d.date || null)).length }, was = alive(old?.eventId); let eventId = null;
    if (row.date && row.at) { const e = { ...fromDraft({ kind: 'event', title: row.title, date: row.date, start: row.at, durationMin: row.stay || 60, timezone: tzOf(t), category: 'fun', note: row.note, location: row.spot?.name || '' }).data, tripId, links: [{ to: tripId, rel: '旅行' }] }; if (was) store.update(was.id, { title: e.title, startAt: e.startAt, endAt: e.endAt, allDay: false, timezone: e.timezone, description: e.description, location: e.location }); eventId = was?.id || store.create('event', { ...e, reminders: [], ...(sample && { sample: true }) }).id; } else if (was) store.remove([was.id]);
    const s = old ? stops.save(id, { ...row, eventId }) : stops.add({ ...row, eventId }, { sample }); return flat(stops.peek(s.id));
  });
};
export const dropStops = (ids) => { const list = [].concat(ids).map((i) => stops.peek(i)).filter(Boolean); return store.tx(`拿掉「${list[0]?.title}」`, () => store.remove([...list.map((s) => s.id), ...list.map((s) => alive(s.eventId)?.id).filter(Boolean)])); };
export const moveStop = (id, date) => { const s = oneStop(id); return saveStop(s.tripId, id, { ...s, date, at: date ? s.at : null, order: stopsIn(s.tripId).filter((x) => x.date === date).length }, { label: date ? `「${s.title}」改到 ${date.slice(5).replace('-', '/')}` : `「${s.title}」先不排` }); };
export const sortStops = (ids) => store.tx('調整順序', () => ids.forEach((id, order) => stops.save(id, { order })));
export const doneStop = (id, done) => stops.save(id, { done }, { label: done ? '去過了' : '還沒去' });

// ── 票 ──
export const ticketsOf = (id) => [...ticketsIn(id)].sort((a, b) => `${a.date || '9'}${a.at || ''}`.localeCompare(`${b.date || '9'}${b.at || ''}`));
export const saveTicket = (tripId, id, d, { sample } = {}) => { const t = trips.peek(tripId), old = id && tickets.peek(id); if (!t) throw new Error('找不到這一趟旅行。'); return store.tx(old ? `修改「${d.title}」` : `加入「${d.title}」`, () => {
  const kind = typeOf(d.type), was = alive(old?.eventId), timed = d.type !== 'stay' && d.date && d.at; let eventId = null;
  if (timed) { const tz = portTz(d.from) || tzOf(t), tz2 = portTz(d.to) || tz, base = fromDraft({ kind: 'event', title: [d.title, d.to && `到${portName(d.to)}`].filter(Boolean).join(' '), date: d.date, start: d.at, durationMin: 60, timezone: tz, category: 'fun', location: d.from || '', note: [d.code && `訂位代號 ${d.code}`, d.seat && `座位 ${d.seat}`].filter(Boolean).join('，') }).data, end = d.toAt && fromDraft({ kind: 'event', title: 'x', date: d.toDate || d.date, start: d.toAt, timezone: tz2 }).data.startAt, data = { ...base, endAt: end && Date.parse(end) > Date.parse(base.startAt) ? end : addMinutes(base.startAt, 60), icon: kind.icon, tripId, links: [{ to: tripId, rel: '旅行' }], reminders: d.type === 'flight' ? [1440, 180] : [60] }; eventId = was?.id || null; if (was) store.update(was.id, { title: data.title, startAt: data.startAt, endAt: data.endAt, timezone: tz, location: data.location, description: data.description }); else eventId = store.create('event', { ...data, ...(sample && { sample: true, reminders: [] }) }).id; } else if (was) store.remove([was.id]);
  const { id: _i, raw: _r, createdAt: _c, updatedAt: _u, ...own } = d, row = { ...own, icon: kind.icon, tripId, eventId }; return old ? tickets.save(id, row) : tickets.add(row, { sample });
}); };
export const dropTicket = (id) => { const x = tickets.peek(id); return store.tx(`刪除「${x.title}」`, () => store.remove([id, alive(x.eventId)?.id].filter(Boolean))); };
/** TPE → 桃園；不是機場代碼的照原樣 */
export const portName = (x) => portOf(x)?.name || x || '';

// ── 行李 ──
export const setPack = (id, pack, label = '整理行李') => trips.save(id, { pack }, { label });
/** 別的模組放東西進行李（衣櫃的「出門帶什麼」就是叫這個） */
export function packMore(id, items) { const t = trips.peek(id); if (!t) throw new Error('找不到這一趟旅行。'); const have = new Set((t.pack || []).map((x) => x.title)), add = items.filter((x) => x.title && !have.has(x.title) && have.add(x.title)).map((x) => ({ id: uid(), group: '其他', done: false, own: true, ...x })); setPack(id, [...(t.pack || []), ...add], `放進 ${add.length} 樣行李`); return add.length; }
/** 照天數、天氣、目的起草。天氣查不到就照一般的氣溫，回傳用了哪些根據 */
export async function autoPack(id) {
  const t = trips.peek(id), days = daysOfTrip(t).length || 3, spot = t.spots?.[0]; let low = null, high = null, wet = false, seen = false;
  if (spot && t.start) try { const { forecast, isWet } = await import('../home/life/weather.mjs'), w = await forecast(spot, { from: t.start, to: t.end }), n = (k, f) => { const l = w.map((d) => d[k]).filter((x) => x !== null && x !== undefined); return l.length ? f(...l) : null; }; low = n('low', Math.min); high = n('high', Math.max); wet = w.some(isWet); seen = low !== null; } catch { /* 沒網路也要能起草 */ }
  const clothes = await wear({ days, low: low ?? 18, high: high ?? 25, wet, occasions: t.purpose?.includes('出差') ? ['上班', '休閒'] : ['休閒'], day: t.start || today() }), now = trips.peek(id), fresh = draftPack({ days, low, high, wet, abroad: abroad(t), iso: isoOf(t), purpose: t.purpose || [], clothes, always: settings.peek('travel.always', []) }), pack = mergePack(now.pack || [], fresh, uid);
  const basis = [`${days} 天`, seen && `${low}～${high}°`, wet && '會下雨', ...(t.purpose || []).slice(0, 2)].filter(Boolean).join('・'); trips.save(id, { pack, packBasis: basis }, { label: '起草行李清單' }); return { pack, basis, added: pack.length - (now.pack || []).length, clothes: !!clothes };
}
/** 衣櫃有東西就挑真的衣服，太少就用「上衣 ×5」這種寫法 */
async function wear(o) { if (!store.all('collection').some((c) => c.system === 'wardrobe')) return null; try { const [w, p] = await Promise.all([import('../wardrobe/data.mjs'), import('../wardrobe/pick.mjs')]), all = w.inCloset(); if (all.length < 8) return null; const list = p.packFor(all, o); return list.length >= 4 ? list.map((g) => g.title) : null; } catch { return null; } }

export const linkTo = (id, ...rest) => ['#/travel', id, ...rest].filter(Boolean).join('/');
