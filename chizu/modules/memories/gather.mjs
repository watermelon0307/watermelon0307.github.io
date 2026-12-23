// 從別的模組把材料拿來：相冊的照片、手帳的日記、日程與旅行、聽過的音樂。只讀，不複製。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { dateOf, fmtDate, timeOf, today } from '../../core/time.mjs';
import { titleOf } from '../../core/registry.mjs';
import { dayOf, keyOfWho, nameOfWho, people, photos, ratioOf, takenOf } from '../album/data.mjs';
import { allTrips } from '../travel/data.mjs';
import { itemsOf } from '../collection/data.mjs';
import { agoText, best, firsts, homeOf, journeys, months, nameTrips, onThisDay } from './weave.mjs';

// 手帳的資料層會帶一整套版型進來，另外載：還沒到或載不到時，照片照樣看得到
const diary = signal(null);
export const diaryReady = import('../journal/data.mjs').then((m) => { diary.value = m; }, (e) => console.warn('手帳沒有載到', e));
const plainOf = (J, p) => { const t = J.mainText(p); return (Array.isArray(t) ? t.join('\n') : typeof t === 'string' ? t : t?.text ?? '').trim(); };
const NONE = [], once = (key, make) => { let was = null, got; return (...a) => { const k = key(...a); if (!was || k.length !== was.length || k.some((x, i) => x !== was[i])) { was = k; got = make(...a); } return got; }; };
const slim = (o) => ({ id: o.id, o, date: dayOf(o), at: takenOf(o), lat: o.spot?.lat, lng: o.spot?.lng, place: o.spot?.name || '', who: (o.people || NONE).map(keyOfWho), fav: !!o.pinned, note: o.note || '', ratio: ratioOf(o) });
export const pics = once(() => [photos()], () => photos().filter((o) => !o.archived).map(slim));
export const written = once(() => [diary.value, store.all('journal')], () => (diary.value ? diary.value.allPages() : NONE).filter((p) => p.date).map((p) => ({ id: p.id, date: p.date, at: p.date + 'T21', title: diary.value.titleOfPage(p) || '', text: plainOf(diary.value, p), mood: p.mood })).filter((p) => p.text || p.title));
const FUN = new Set(['life', 'fun']), plans = once(() => [store.all('event')], () => store.all('event').filter((e) => e.startAt && !e.recurrence && e.status !== 'cancelled' && !e.allDay && (FUN.has(e.category) || e.location)).map((e) => ({ id: e.id, date: dateOf(e.startAt), at: e.startAt, time: timeOf(e.startAt), title: titleOf(e), place: e.location || '' })));
const heard = once(() => [store.all('record')], () => itemsOf('music').filter((x) => x.startedAt || x.doneAt).map((x) => ({ id: x.id, date: x.startedAt || x.doneAt, at: (x.startedAt || x.doneAt) + 'T22', title: x.title, by: x.creator || '', x })));
const trips = once(() => [store.all('record')], () => allTrips().map((x) => x.t).filter((t) => t.start && t.start <= today()));

export const home = once(() => [pics()], () => homeOf(pics()));
export const travels = once(() => [pics(), trips()], () => nameTrips(journeys(pics(), { home: home() }), trips()));
export const thisDay = once(() => [pics(), written(), today()], () => onThisDay(pics(), written(), today()));
export const firstTimes = once(() => [pics()], () => firsts(pics(), home()));
export const byMonth = once(() => [pics()], () => months(pics()));
export const company = () => people(photos());
export const lifeTrips = () => trips();

const between = (list, a, b) => list.filter((x) => x.date >= a && x.date <= b), span = (a, b) => (a === b ? fmtDate(a, { week: false }) : `${fmtDate(a, { week: false })}－${fmtDate(b, { week: false, year: a.slice(0, 4) !== b.slice(0, 4) })}`);
const range = (a, b, more) => ({ photos: between(pics(), a, b), pages: between(written(), a, b), events: between(plans(), a, b), songs: between(heard(), a, b), start: a, end: b, sub: span(a, b), home: home(), ...more });
/** 一段回憶：type 是 day trip with month m first；找不到回 null */
export function momentOf(type, key) {
  if (type === 'day') { const hit = thisDay().find((x) => x.date === key), r = range(key, key); return r.photos.length || r.pages.length ? { ...r, title: hit ? agoText(hit) : fmtDate(key, { week: false }), sub: fmtDate(key) } : null; }
  if (type === 'trip') { const j = travels().find((x) => x.id === key) || (/^\d{4}-\d\d-\d\d_\d{4}-\d\d-\d\d$/.test(key) ? { start: key.slice(0, 10), end: key.slice(11), title: '那幾天' } : null); return j && range(j.start, j.end, { title: j.title, tripId: j.tripId, trip: true }); }
  if (type === 'with') { const p = company().find((x) => x.key === key); if (!p) return null; const list = pics().filter((x) => x.who.includes(key)), d = list.map((x) => x.date).sort(); return { photos: list, pages: NONE, events: NONE, songs: NONE, start: d[0], end: d.at(-1), title: `和${p.name}`, sub: `${d[0].slice(0, 4)}${d[0].slice(0, 4) === d.at(-1).slice(0, 4) ? '' : '－' + d.at(-1).slice(0, 4)}・${list.length} 張`, home: null }; }
  if (type === 'month') { const list = pics().filter((x) => x.date.startsWith(key)); return list.length || written().some((x) => x.date.startsWith(key)) ? range(key + '-01', key + '-31', { title: `${+key.slice(5)} 月`, sub: key.slice(0, 4) + ' 年' }) : null; }
  if (type === 'm') { const m = store.get(key); if (m?.kind !== 'memory' || m.deletedAt) return null; const list = (m.photos || NONE).map((id) => store.get(id)).filter((o) => o && !o.deletedAt).map(slim), song = m.songId && store.get(m.songId); return { memory: m, photos: list, pages: m.note ? [{ id: null, date: m.date || list[0]?.date || dateOf(m.createdAt), at: '', title: '', text: m.note }] : NONE, events: NONE, songs: song && !song.deletedAt ? [{ id: song.id, date: m.date || list[0]?.date, title: song.title, by: song.author || '', file: song }] : NONE, start: m.date, end: m.endDate || m.date, title: m.title, sub: [m.date && span(m.date, m.endDate || m.date), m.place?.name].filter(Boolean).join('・'), home: null }; }
  return null;
}
export const nameOf = (who) => nameOfWho(who);
export { agoText, best };
