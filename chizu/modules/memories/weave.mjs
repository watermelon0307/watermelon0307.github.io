// 把照片、日記、行程、音樂編成一段一段的回憶。純函式：吃整理過的資料，吐出可以一頁一頁翻的內容。
// 照片 = { id, date, at, lat, lng, place, who:[key], fav, note, ratio }　日記 = { id, date, title, text }　行程 = { id, date, time, title, place }
import { addDays, diffDays } from '../../core/time.mjs';

const RAD = Math.PI / 180, NUM = '〇一二三四五六七八九十';
export const km = (a, b) => { const p = (b.lat - a.lat) * RAD, q = (b.lng - a.lng) * RAD, h = Math.sin(p / 2) ** 2 + Math.cos(a.lat * RAD) * Math.cos(b.lat * RAD) * Math.sin(q / 2) ** 2; return 12742 * Math.asin(Math.min(1, Math.sqrt(h))); };
const has = (p) => Number.isFinite(p.lat) && Number.isFinite(p.lng), byTime = (a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0), top = (list) => { const m = new Map(); for (const x of list) if (x) m.set(x, (m.get(x) || 0) + 1); return [...m].sort((a, b) => b[1] - a[1]).map((x) => x[0]); };
export const daysWord = (n) => (n <= 10 ? NUM[n] : String(n)).replace(/^二$/, '兩') + '天';

/** 家在哪：最多天出現的地方。看不出來就回 null，那樣每一段連續的日子都算旅程 */
export function homeOf(photos) {
  const days = new Map(); for (const p of photos) if (p.place && has(p)) { const x = days.get(p.place) || { days: new Set(), p }; x.days.add(p.date); days.set(p.place, x); } const list = [...days.values()].sort((a, b) => b.days.size - a.days.size), all = list.reduce((n, x) => n + x.days.size, 0); return list[0] && list[0].days.size >= 3 && list[0].days.size / all >= 0.25 && (!list[1] || list[0].days.size > list[1].days.size) ? { name: list[0].p.place, lat: list[0].p.lat, lng: list[0].p.lng } : null;
}
/** 一段旅程：離家夠遠、日期連著（中間最多空兩天）、地點連得起來 */
export function journeys(photos, { home = homeOf(photos), gap = 2, far = 40, min = 3 } = {}) {
  const list = photos.filter((p) => p.date).sort(byTime), out = []; let run = null, wait = [];
  const end = () => { if (run) { run.list.push(...wait.filter((p) => p.date === run.last.date)); if (run.list.length >= min || (run.list.length >= 2 && run.last.date !== run.list[0].date)) out.push(run.list); } run = null; };
  for (const p of list) {
    if (!has(p)) { wait.push(p); continue; } if (home && km(home, p) <= far) { end(); wait = []; continue; }   // 沒有地點的先留著，下一張還在同一段路上就一起算
    if (run && (diffDays(run.last.date, p.date) > gap || km(run.last, p) > 600)) end(); if (!run) { run = { list: wait.filter((x) => x.date === p.date) }; wait = []; }
    run.list.push(...wait, p); wait = []; run.last = p;
  }
  end();
  return out.map((l) => { const start = l[0].date, stop = l.at(-1).date, days = diffDays(start, stop) + 1, places = top(l.map((p) => p.place)); return { id: `${start}_${stop}`, start, end: stop, days, places, title: `${places.slice(0, 2).join('、') || '出門'}・${daysWord(days)}`, list: l }; }).reverse();
}
/** 旅行裡有同一段日期的，用你自己取的名字 */
export const nameTrips = (list, trips) => list.map((j) => { const t = trips.find((x) => x.start && x.start <= j.end && (x.end || x.start) >= j.start); return t ? { ...j, title: t.title, tripId: t.id, start: t.start < j.start ? t.start : j.start, end: (t.end || t.start) > j.end ? t.end || t.start : j.end } : j; });
/** 往年的今天；今天剛好沒有就找前後三天最近的 → [{ year, ago, off, date, photos, pages }] */
export function onThisDay(photos, pages, today) {
  const y = today.slice(0, 4); for (const off of [0, -1, 1, -2, 2, -3, 3]) { const md = addDays(today, off).slice(5), hit = new Map(), put = (k, x) => { if (x.date?.slice(5) !== md || x.date.slice(0, 4) >= y) return; const key = x.date; if (!hit.has(key)) hit.set(key, { year: +key.slice(0, 4), ago: +y - +key.slice(0, 4), off, date: key, photos: [], pages: [] }); hit.get(key)[k].push(x); }; for (const p of photos) put('photos', p); for (const p of pages) put('pages', p); if (hit.size) return [...hit.values()].sort((a, b) => b.year - a.year); } return [];
}
export const agoText = (x) => `${x.ago === 1 ? '去年' : x.ago === 2 ? '前年' : `${x.ago} 年前`}${x.off === 0 ? '的今天' : '的這幾天'}`;
/** 第一次去的地方：每個地方最早的那一張；家不算 */
export function firsts(photos, home = homeOf(photos)) { const m = new Map(); for (const p of [...photos].sort(byTime)) if (p.place && p.place !== home?.name && !m.has(p.place)) m.set(p.place, p); return [...m].map(([place, p]) => ({ place, date: p.date, photo: p })).sort((a, b) => (a.date < b.date ? 1 : -1)); }
/** 一組照片裡挑最能代表的：最愛、有說明、橫的優先 */
export const best = (list) => [...list].sort((a, b) => score(b) - score(a))[0] || null, score = (p) => (p.fav ? 4 : 0) + (p.note ? 1.5 : 0) + (p.who?.length ? 1 : 0) + (p.ratio > 1.1 ? 0.8 : 0);
export function months(photos) { const m = new Map(); for (const p of photos) if (p.date) { const k = p.date.slice(0, 7); if (!m.has(k)) m.set(k, []); m.get(k).push(p); } return [...m].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([key, list]) => ({ key, count: list.length, photo: best(list), list })); }
/** 太多張時平均抽，最愛的一定留 */
export function thin(list, max) { if (list.length <= max) return list; const keep = new Set(list.filter((p) => p.fav).slice(0, max)), rest = list.filter((p) => !keep.has(p)), n = max - keep.size; for (let i = 0; i < n; i++) keep.add(rest[Math.floor((i * rest.length) / n)]); return list.filter((p) => keep.has(p)); }

function lay(list) {
  const out = []; let full = -9;
  for (let i = 0; i < list.length;) {
    const p = list[i], q = list[i + 1], r = list[i + 2], long = (x) => (x?.note || '').length > 22, land = (x) => x.ratio >= 1.15;
    if (p.fav && land(p) && out.length - full > 2) { full = out.length; out.push({ k: 'full', photos: [p] }); i++; } else if (long(p) || !q) { out.push({ k: 'one', photos: [p] }); i++; } else if (r && !long(q) && !long(r) && !r.fav && list.length - i !== 4) { out.push({ k: 'three', photos: [p, q, r] }); i += 3; } else if (!long(q)) { out.push({ k: 'two', photos: [p, q], stack: land(p) && land(q) }); i += 2; } else { out.push({ k: 'one', photos: [p] }); i++; }
  }
  return out;
}
/** 排成一頁一頁。那一天先看到照片，再看到那天寫的字；行程兩件以上自己一頁 */
export function compose({ title, sub = '', photos = [], pages = [], events = [], songs = [], home = null, trip = false, max = 60 }) {
  const all = thin([...photos].sort(byTime), max), cover = best(all), out = [{ k: 'cover', photos: cover ? [cover] : [], title, sub }], dates = [...new Set([...all, ...pages, ...events, ...songs].map((x) => x.date).filter(Boolean))].sort(), spots = []; for (const p of all) if (has(p) && !spots.some((s) => km(s, p) < 5)) spots.push({ lat: p.lat, lng: p.lng, name: p.place });
  if (trip && home && spots.length === 1) spots.unshift(home); if (spots.length > 1) out.push({ k: 'map', spots: spots.slice(0, 24), away: home ? Math.round(Math.max(...spots.map((s) => km(home, s)))) : 0 });
  dates.forEach((date, i) => {
    const list = lay(all.filter((p) => p.date === date && (p !== cover || all.length < 4))), words = pages.filter((p) => p.date === date).map((p) => ({ k: 'words', page: p })), plan = events.filter((e) => e.date === date), day = [...list.slice(0, 1), ...words, ...list.slice(1), ...songs.filter((s) => s.date === date).map((song) => ({ k: 'song', song }))]; if (plan.length > 1) day.unshift({ k: 'plan', events: plan }); else if (plan.length) (day[0] || (day[0] = { k: 'plan', events: plan })).event = plan[0];
    if (!day.length) return; day[0].head = trip && dates.length > 1 ? `第 ${i + 1} 天` : ''; for (const p of day) p.date = date; out.push(...day);
  });
  const who = new Set(all.flatMap((p) => p.who || [])); out.push({ k: 'end', photos: thin(all, 6), count: photos.length, days: dates.length, places: top(all.map((p) => p.place)), people: who.size, words: pages.length }); return out;
}
