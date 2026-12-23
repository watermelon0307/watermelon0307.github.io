// 旅行的工具：開一本、行李、加地點、加票、問行程、花了多少。
import { go } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { addDays, diffDays, fmtDate, isDate, isTime, today } from '../../core/time.mjs';
import { addTrip, allTrips, autoPack, daysLeft, linkTo, oneTrip, packMore, portName, saveStop, saveTicket, setPack, stopsOf, stopsOn, ticketsOf, trips } from './data.mjs';
import { PURPOSES, daysOfTrip, packedOf, phase, readBooking } from './facts.mjs';
import { cities, warm } from './map.mjs';
import { todo } from './ready-list.mjs';

const need = (name) => { const t = oneTrip(name); if (!t) throw new Error(name ? `找不到「${name}」這趟旅行。先說「12/24 到 12/28 去${name}玩」，就會開一本。` : '還沒有旅行。先說「12/24 到 12/28 去京都玩」，就會開一本。'); return t; };
/** 地名先查離線的城市表；查不到就只記名字，位置之後再補 */
async function placeOf(text) { const { findCities } = await import('../../views/more-geo.mjs'), list = await cities().catch(() => []), out = []; for (const name of String(text || '').split(/[、,，/＋+和跟]/).map((x) => x.trim()).filter(Boolean).slice(0, 8)) { const c = findCities(list, name, 1)[0]; out.push(c ? { name: c.zh || name, lat: c.lat, lng: c.lng, iso: c.iso } : { name }); } return out; }
export async function planTrip({ place, title, start, end, days, budget, purpose }) {
  if (!String(place || title || '').trim()) throw new Error('要去哪裡？'); const from = isDate(start) ? start : null, to = from ? (isDate(end) && end >= from ? end : addDays(from, Math.max(1, Math.min(90, Math.round(days || 1))) - 1)) : null, spots = await placeOf(place || title), kinds = [].concat(purpose || []).filter((x) => PURPOSES.includes(x)), name = title || spots.map((s) => s.name).join('・');
  const old = allTrips().find((x) => x.t.title === name && x.t.start === from); if (old) return { message: `「${name}」已經有一本了。`, ids: [old.t.id], open: linkTo(old.t.id) }; const t = addTrip({ title: name, spots, start: from, end: to, budget: budget > 0 ? budget : null, purpose: kinds.length ? kinds : ['城市走走'] }); warm(); const pack = await autoPack(t.id).catch(() => null);
  return { message: `開好「${t.title}」了${from ? `，${fmtDate(from)}出發，${diffDays(from, to) + 1} 天，日程上也有` : '，還沒決定日期，先放在想去的'}。${pack ? `行李清單先列了 ${pack.added} 樣。` : ''}`, data: { id: t.id, title: t.title, start: from, end: to }, ids: [t.id], open: linkTo(t.id), undo: true };
}
const leftIn = (t) => (t.pack || []).filter((x) => !x.done), sayLeft = (t) => { const l = leftIn(t); return `「${t.title}」的行李${l.length ? `還有 ${l.length} 樣沒裝：${l.slice(0, 12).map((x) => x.title).join('、')}${l.length > 12 ? '…' : ''}` : '都裝好了'}。`; };
export async function packingList({ trip, add, redraft } = {}) {
  const t = need(trip), extra = [].concat(add || []).map((x) => String(x).trim()).filter(Boolean); if (extra.length) packMore(t.id, extra.map((title) => ({ title }))); else if (redraft || !(t.pack || []).length) await autoPack(t.id);
  const now = trips.peek(t.id), p = packedOf(now.pack); return { message: `${extra.length ? `加了${extra.join('、')}。` : ''}${sayLeft(now)}`, data: { packed: p.done, total: p.all, items: (now.pack || []).map((x) => ({ title: x.title, qty: x.qty || 1, group: x.group, done: !!x.done })) }, ids: [t.id], open: linkTo(t.id, 'pack'), undo: extra.length > 0 };
}
const packed = (t, done) => { const words = [].concat(done || []).map((x) => String(x).trim()).filter(Boolean); return (t.pack || []).filter((x) => words.some((w) => x.title.includes(w) || w.includes(x.title))); };
export function packItem({ trip, done }) { const t = need(trip), hit = new Set(packed(t, done).map((x) => x.id)); if (!hit.size) throw new Error(`「${t.title}」的行李裡沒有「${[].concat(done || []).join('、')}」。`); setPack(t.id, t.pack.map((x) => (hit.has(x.id) ? { ...x, done: true } : x)), '裝好了'); return { message: sayLeft(trips.peek(t.id)), ids: [t.id], open: linkTo(t.id, 'pack'), undo: true }; }
export function seePack({ trip, done }) { const l = packed(need(trip), done); return l.length ? l.map((x) => ({ title: x.title, before: x.done ? '已經裝了' : '還沒裝', after: '裝好了' })) : '行李裡沒有這樣東西。'; }
export function addStop({ trip, title, date, time, note }) { const t = need(trip), days = daysOfTrip(t), d = isDate(date) ? date : null; if (d && days.length && !days.includes(d)) throw new Error(`「${t.title}」是 ${fmtDate(t.start)} 到 ${fmtDate(t.end)}，${fmtDate(d)}不在裡面。換一天，或先改旅行的日期。`); const s = saveStop(t.id, null, { title, date: d, at: isTime(time) ? time : null, note: note || '' }); return { message: d ? `「${s.title}」排進${fmtDate(d)}${s.at ? ` ${s.at}` : ''}了。` : `「${s.title}」放進「${t.title}」想去的。`, ids: [s.id], open: linkTo(t.id, d || 'pool'), undo: true }; }
/** 貼上整封訂位信也行；照日期找是哪一趟 */
export function addTicket({ trip, text, ...d }) {
  const got = text ? readBooking(text, today()) : null, k = { ...(got || {}), ...Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined && v !== '')) }; if (!k.title) throw new Error('看不出是什麼票。貼上整封訂位信，或說航班、車次和日期。'); const { score, ...row } = k, near = !trip && row.date && allTrips().find(({ t }) => t.start && row.date >= addDays(t.start, -1) && row.date <= addDays(t.end, 1))?.t, t = near || need(trip);
  if (ticketsOf(t.id).some((x) => x.title === row.title && x.date === row.date && x.at === row.at)) return { message: `「${row.title}」已經在「${t.title}」裡了。`, open: linkTo(t.id, 'tickets') }; const s = saveTicket(t.id, null, { type: 'show', ...row }); return { message: `「${s.title}」放進「${t.title}」了${s.date ? `，${fmtDate(s.date)}${s.at ? ` ${s.at}` : ''}` : ''}${s.code ? `，訂位代號 ${s.code}` : ''}。`, ids: [s.id], open: linkTo(t.id, 'tickets', s.id), undo: true };
}
export function tripInfo({ trip, date } = {}) {
  const t = need(trip), on = phase(t, today()), d = isDate(date) ? date : on === 'now' ? today() : null, day = d && daysOfTrip(t).indexOf(d) + 1, rides = ticketsOf(t.id).filter((k) => k.date === d), list = d ? stopsOn(t.id, d) : [];
  const head = on === 'wish' ? `「${t.title}」還沒決定日期。` : on === 'past' ? `「${t.title}」是 ${fmtDate(t.start)} 到 ${fmtDate(t.end)}。` : on === 'now' ? `今天是「${t.title}」第 ${daysOfTrip(t).indexOf(today()) + 1} 天。` : `「${t.title}」${fmtDate(t.start)}出發，還有 ${daysLeft(t)} 天。`, left = on === 'ahead' ? todo(t).filter((x) => !x.ok) : [];
  return { message: head + (day ? `第 ${day} 天：${[...rides.map((k) => `${k.at || ''} ${k.title}${k.to ? `到${portName(k.to)}` : ''}`), ...list.map((s) => `${s.at || ''} ${s.title}`)].map((x) => x.trim()).join('、') || '還沒排'}。` : '') + (left.length ? `還沒弄好：${left.map((x) => x.title).join('、')}。` : ''), data: { id: t.id, title: t.title, start: t.start, end: t.end, days: daysOfTrip(t).map((x) => ({ date: x, stops: stopsOn(t.id, x).map((s) => ({ time: s.at, title: s.title })) })), wish: stopsOf(t.id).filter((s) => !s.date).map((s) => s.title) }, ids: [t.id], open: linkTo(t.id, d || '') };
}
export async function tripSpend({ trip } = {}) { const t = need(trip), { totals } = await import('./spend.mjs'), { money } = await import('../ledger/money.mjs'), { total, cats } = totals(t), left = (Number(t.budget) || 0) - total; return { message: `「${t.title}」花了 ${money(Math.round(total))}${cats.length ? `，${cats.slice(0, 3).map((c) => `${c.name} ${money(Math.round(c.total))}`).join('、')}` : ''}。${t.budget ? (left >= 0 ? `預算還有 ${money(Math.round(left))}。` : `超過預算 ${money(Math.round(-left))}。`) : ''}`, data: { total: Math.round(total), budget: t.budget || null, categories: cats }, ids: [t.id], open: linkTo(t.id, 'spend') }; }

/** 一個月前看護照簽證、前兩天看行李。機票火車的提醒跟著日程走 */
export function reminders({ from, to }) {
  if (!settings.peek('travel.remind', true)) return []; const out = [], put = (key, d, time, x) => { const at = new Date(`${d}T${time}`).getTime(); if (at >= from && at <= to) out.push({ key, at, icon: 'luggage', actions: [], ...x }); };
  for (const { t, on } of allTrips()) { if (on !== 'ahead') continue; const p = packedOf(t.pack), papers = todo(t).filter((x) => ['passport', 'visa'].includes(x.id) && !x.ok); if (papers.length) put(`travel.papers.${t.id}`, addDays(t.start, -30), '10:20', { title: `「${t.title}」還有一個月`, body: `看一下${papers.map((x) => x.title).join('和')}`, open: linkTo(t.id, 'ready') }); if (p.done < p.all || !p.all) put(`travel.pack.${t.id}`, addDays(t.start, -2), '19:40', { title: `後天出發去${t.place || t.title}`, body: p.all ? `行李還有 ${p.all - p.done} 樣` : '可以開始收行李了', open: linkTo(t.id, 'pack'), actions: [{ id: 'open', label: '看行李', run: () => go(linkTo(t.id, 'pack')) }] }); }
  return out;
}
