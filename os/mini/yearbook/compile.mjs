// 把一段時間編成一本書：挑照片、分章、排跨頁。不用 AI，只用聊天室裡大家都看得到的東西。
//   const g = await gather(app, from, to)                     // from、to 日期鍵，兩天都算
//   g.count → { trip, memory, photo, quote, num }，給人看「有多少東西可以放」
//   const { title, pages, from, to } = await assemble(app, g, { want: { trip, memory, photo, quote, num, faces }, title })
// 版型怎麼輪、每一張照片放哪裡都在這裡決定；編好之後，每一頁都可以再改。
import { time } from '../../social/kit.mjs';
import { facts, cn } from '../collage/facts.mjs';
import { whenOf, photosIn } from '../collage/sources.mjs';
import { photoImg } from '../collage/photos.mjs';
import { newId } from '../collage/desk.mjs';
import { plus, gap } from '../calendar/days.mjs';
import { dots, encode, seat } from './spread.mjs';

export const MOST = 48;   // 一本最多幾個跨頁
const TARGET = 30, DAY = 864e5, isKey = (k) => /^\d{4}-\d\d-\d\d$/.test(k || ''), cut = (s, n) => { const c = [...String(s || '').replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n - 1).join('') + '…' : c.join(''); };
const YEAR = (y) => [...String(y)].map((c) => '〇一二三四五六七八九'[+c]).join('');
export const spanText = (a, b) => (!isKey(a) ? '' : a === b ? dots(a) : a.slice(0, 4) === b.slice(0, 4) && a.endsWith('-01-01') && b.endsWith('-12-31') ? a.slice(0, 4) : dots(a) + ' – ' + (a.slice(0, 4) === b.slice(0, 4) ? dots(b).slice(5) : dots(b)));
/** 沒取名字時的書名 */
export function titleFor(a, b, trip) {
  if (trip) return cut(trip.title || trip.data.dest || '旅行', 20); const y = +a.slice(0, 4), m = +a.slice(5, 7), y2 = +b.slice(0, 4), m2 = +b.slice(5, 7), n = (y2 - y) * 12 + m2 - m + 1; if (y === y2 && m === 1 && m2 === 12) return '我們的' + YEAR(y); if (n === 1) return YEAR(y) + '年' + cn(m) + '月'; if (y === y2 && n === 6 && (m === 1 || m === 7)) return YEAR(y) + (m === 1 ? '上半年' : '下半年'); if (y === y2) return cn(m) + '月到' + cn(m2) + '月'; return YEAR(y) + '到' + YEAR(y2);
}

// ---------- 收集 ----------
/** 日記裡適合單獨放一頁的一句：不要太短，也不要整段搬 */
export function sentence(body) {
  const all = String(body || '').split(/(?<=[。！？!?\n])/).map((s) => s.replace(/\s+/g, ' ').trim()).filter((s) => s && !/https?:/.test(s)), out = [];   // lint-ok 斷句用的標點
  all.forEach((s, i) => { for (const t of [s, i + 1 < all.length ? s + all[i + 1] : null]) { if (!t) continue; const n = [...t].length; if (n < 9 || n > 84) continue; out.push([Math.abs(n - 30) / 30 - (/我們|你|一起/.test(t) ? .5 : 0) - (/想|記得|喜歡|謝謝|第一次|原來|還是/.test(t) ? .25 : 0) + (/^\d/.test(t) ? .4 : 0), t]); } });
  return out.sort((a, b) => a[0] - b[0])[0]?.[1] || '';
}
/** 大家都看得到的日記：封著的、跳過的、沒寫字的都不算 */
export function diaryOf(store, from, to) { return (store?.list('entry') || []).filter((x) => !x.sealed && !x.hidden && !x.data.skip && x.body).map((x) => ({ x, day: isKey(x.slot) ? x.slot : isKey(x.data.day) ? x.data.day : time.dayKey(x.made) })).filter((e) => (!from || e.day >= from) && (!to || e.day <= to)).sort((a, b) => (a.day < b.day ? -1 : 1)); }
/** 一趟旅行：停留的地方照天排 */
export function tripOf(store, t) {
  const d = t.data, stops = store.list('stop', { parent: t.id }).filter((x) => x.data.d).sort((a, b) => a.data.d - b.data.d || String(a.data.at || '99').localeCompare(String(b.data.at || '99')) || a.pos - b.pos), n = isKey(d.from) && isKey(d.to) ? gap(d.from, d.to) + 1 : d.n || 1, ev = []; let last = 0;
  for (const s of stops) { ev.push({ d: s.data.d !== last ? (n > 1 ? '第' + cn(s.data.d) + '天' : '') : '', s: cut(s.title, 12) }); last = s.data.d; } let list = ev; if (ev.length > 8) { list = []; for (let k = 1; k <= Math.min(8, n); k++) { const m = stops.filter((s) => s.data.d === k); if (m.length) list.push({ d: '第' + cn(k) + '天', s: cut(m.slice(0, 2).map((s) => s.title).join('、'), 15) }); } }
  return { ev: list.map((e) => (e.d ? e : { s: e.s })), when: isKey(d.from) ? spanText(d.from, isKey(d.to) ? d.to : d.from) : d.n ? cn(d.n) + '天' : '', n, from: d.from, to: isKey(d.to) ? d.to : d.from };
}
export async function gather(app, from, to) {
  const a = time.fromKey(from), b = time.fromKey(plus(to, 1)), f = await facts(app, a, b), s = f.stores, inK = (k) => isKey(k) && k >= from && k <= to;
  const trips = (s.travel?.list('trip') || []).filter((t) => isKey(t.data.from) && t.data.from <= to && (t.data.to || t.data.from) >= from && whenOf(t.data.from) <= Date.now()).sort((x, y) => (x.data.from < y.data.from ? -1 : 1)), mems = (s.memory?.list('memory') || []).filter((m) => inK(String(m.data.date || '').slice(0, 10)) || (m.data.rough && String(m.data.date || '') >= from.slice(0, 7) && String(m.data.date || '') <= to)).sort((x, y) => (x.data.date < y.data.date ? -1 : 1)), diary = diaryOf(s.diary, from, to).map((e) => ({ ...e, say: sentence(e.x.body) })).filter((e) => e.say);
  return { f, from, to, trips, mems, diary, photos: f.photos, count: { trip: trips.length, memory: mems.length, photo: f.photos.length, quote: diary.length, num: f.nums.length } };
}

// ---------- 排 ----------
/** 長文章分成幾頁「長信」：一頁大約放得下 1000 個字，斷在句子和句子中間 */
export function letters(s, h) { const out = []; let t = String(s || '').trim(); while (t) { let k = t.length; if ([...t].length > 1050) { const a = [...t].slice(0, 1000).join('').length; k = Math.max(t.lastIndexOf('\n', a), t.lastIndexOf('。', a) + 1, 1); if (k < a * .5) k = a; } out.push({ t: 'letter', s: t.slice(0, k).trim(), ...(h && !out.length && { h }) }); t = t.slice(k).trim(); } return out; }
const asp = (p) => (p.w && p.h ? p.w / p.h : 1.33), pick = (all, n) => { if (all.length <= n) return all; const cap = all.filter((p) => p.cap), rest = all.filter((p) => !p.cap), keep = new Set(cap.length > n ? spread(cap, n) : [...cap, ...spread(rest, n - cap.length)]); return all.filter((p) => keep.has(p)); };
const spread = (all, n) => (n <= 0 ? [] : all.length <= n ? all : n === 1 ? [all[all.length >> 1]] : Array.from({ length: n }, (_, i) => all[Math.round(i * (all.length - 1) / (n - 1))]));
const ph = (p) => { const o = { b: p.b, w: Math.round(p.w) || 0, h: Math.round(p.h) || 0 }; if (p.cap) o.s = cut(p.cap, 40); if (p.by) o.by = p.by; return o; };
/** 一群照片 → 幾個跨頁。last 記住上一個版型，不要連續兩頁長一樣 */
class Hand {
  constructor() { this.last = ''; this.turn = 0; this.n = {}; }
  say(t) { this.last = t; this.n[t] = (this.n[t] || 0) + 1; } mirror() { return ++this.turn % 2 === 0; }
  one(list, o = {}) {
    const n = list.length, wide = list.filter((p) => asp(p) > 1.12).length, can = n === 1 ? (asp(list[0]) > 1.25 ? ['bleed', 'quiet'] : ['one', 'quiet']) : n === 2 ? ['pair'] : n === 3 ? ['three', 'corner'] : n === 4 ? ['corner', 'grid'] : n <= 7 ? ['grid'] : n <= 9 ? (wide > n * .6 ? ['proof', 'grid'] : ['grid']) : ['proof'];
    if (n === 1 && (o.s || o.h) && !(asp(list[0]) > 1.25 && !o.s)) can.unshift('one'); const t = can.filter((x) => x !== this.last).sort((a, b) => (this.n[a] || 0) - (this.n[b] || 0))[0] || can[0]; this.say(t); const use = seat(t, list);
    const p = { t, ph: use.map(ph) }, tall = { one: ['h', 's', 'q'], quiet: ['h', 'q'], grid: ['h', 's', 'q'], proof: ['h'], corner: ['h', 'q'] }[t] || []; for (const k of tall) if (o[k]) p[k] = o[k]; if (['one', 'quiet', 'three', 'grid', 'bleed'].includes(t) && this.mirror()) p.m = 1; if (t === 'one' && !p.s && p.ph[0].s) { p.h ||= p.ph[0].s; } if (t === 'quiet' && !p.h && p.ph[0].s) { p.h = p.ph[0].s; delete p.ph[0].s; } return p;
  }
}
/** 依日期分群：同一天的在一起，相隔兩天以內、同一本相冊的也算 */
function clusters(photos, want) {
  let out = []; for (const p of photos) { const c = out.at(-1), q = c?.at(-1); if (q && (time.dayKey(q.at) === time.dayKey(p.at) || (p.at - q.at < 2 * DAY && p.pack === q.pack)) && c.length < 18) c.push(p); else out.push([p]); }
  while (out.length > Math.max(1, want)) { let best = -1, n = 99; for (let i = 0; i + 1 < out.length; i++) { const m = out[i].length + out[i + 1].length; if (m < n) { n = m; best = i; } } if (best < 0 || n > 9) break; out.splice(best, 2, [...out[best], ...out[best + 1]]); }
  return out.flatMap((c) => (c.length > 9 && c.length < 14 ? [c.slice(0, 1), c.slice(1, 10), ...(c.length > 10 ? [c.slice(10)] : [])] : [c]));
}
const monthName = (ks) => { const m = ks.map((k) => +k.slice(5)); return m.length === 1 ? cn(m[0]) + '月' : m.length === 2 ? cn(m[0]) + '月、' + cn(m[1]) + '月' : cn(m[0]) + '月到' + cn(m.at(-1)) + '月'; };
const dayLabel = (c) => { const a = time.dayKey(c[0].at), b = time.dayKey(c.at(-1).at); return a === b ? dots(a) : dots(a) + ' – ' + dots(b).slice(5); };

export async function assemble(app, g, { want = {}, title, trip } = {}) {
  const w = { trip: 1, memory: 1, photo: 1, quote: 1, num: 1, faces: 1, ...want }, hand = new Hand(), used = new Set(), take = (l) => l.filter((p) => !used.has(p.b) && used.add(p.b)), units = [], { from, to, f } = g, near = (k, days = 1) => g.photos.filter((p) => !used.has(p.b) && Math.abs(p.at - whenOf(k)) < days * DAY + DAY / 2);
  const all = w.photo ? g.photos : [];
  // 旅行：手帳裡的照片，加上那幾天相冊裡的
  if (w.trip) for (const t of g.trips) {
    const i = tripOf(f.stores.travel, t), a = whenOf(i.from) - DAY / 2, b = whenOf(i.to) + DAY / 2, own = (f.stores.travel.list('photo', { parent: t.id }) || []).flatMap(photosIn), mine = own.map((p) => g.photos.find((q) => q.b === p.b) || p), list = take([...mine, ...all.filter((p) => p.at >= a && p.at < b && !mine.some((q) => q.b === p.b))].sort((x, y) => x.at - y.at)), best = pick(list, 24), head = spread(best, best.length > 3 ? 3 : best.length), rest = best.filter((p) => !head.includes(p));
    const pages = [{ t: 'trip', h: cut(t.data.dest || t.title, 8), q: i.when, ev: i.ev, ph: seat('trip', head).map(ph) }]; hand.say('trip'); clusters(rest, 5).forEach((c) => pages.push(hand.one(c, { q: dayLabel(c), h: i.n > 1 && c.every((p) => time.dayKey(p.at) === time.dayKey(c[0].at)) ? '第' + cn(Math.max(1, gap(i.from, time.dayKey(c[0].at)) + 1)) + '天' : '' }))); units.push({ at: whenOf(i.from), pages, name: pages[0].h });
  }
  // 共同記憶：有照片的配照片，只有字的自己一頁
  if (w.memory) for (const m of g.mems) {
    const at = whenOf(m.data.date), q = [dots(m.data.date), cut(m.data.place, 16)].filter(Boolean).join('　'), had = photosIn(m), list = take(had.length ? had : m.data.rough ? [] : near(m.data.date, 0).slice(0, 1)), full = String(m.body || '').trim(), long = [...full].length > 340, body = long ? '' : full, pages = [], first = list[0];
    if (first) { const p = hand.one([first], { h: cut(m.title, 24), s: body, q }); if (p.t !== 'one' && body) Object.assign(p, { t: 'one', s: body, q }); if (p.t === 'bleed') p.ph[0].s = cut(m.title, 30); pages.push(p); if (long) pages.push(...letters(full)); if (list.length > 1) pages.push(...clusters(pick(list.slice(1), 9), 1).map((c) => hand.one(c, {}))); } else if ([...full].length > 160) { pages.push(...letters(full, cut(m.title, 24))); hand.say('letter'); } else { pages.push({ t: 'quote', s: body || m.title, q: (body ? cut(m.title, 20) + '　' : '') + q, m: hand.mirror() ? 1 : null }); hand.say('quote'); }
    units.push({ at, pages, name: cut(m.title, 16) });
  }
  // 剩下的照片：照月份，一個月最多 24 張
  const left = take(all.slice()), months = new Map(); for (const p of left) { const k = time.dayKey(p.at).slice(0, 7); months.set(k, [...(months.get(k) || []), p]); }
  const room = Math.max(4, TARGET - units.reduce((n, u) => n + u.pages.length, 0) - 5), sum = left.length || 1; for (const [, list] of months) { const some = pick(list, 24), n = Math.max(1, Math.min(6, Math.round(room * Math.sqrt(list.length) / Math.sqrt(sum) / Math.sqrt(months.size)))); for (const c of clusters(some, n)) units.push({ at: c[0].at, pages: [hand.one(c, { q: dayLabel(c), h: c.length > 3 && c.every((p) => p.pack === c[0].pack) && c[0].src === 'album' ? cut(c[0].pack, 16) : '' })] }); }
  // 日記：大約兩個月一句，分散開
  if (w.quote && g.diary.length) { const n = Math.min(6, g.diary.length, Math.max(1, Math.ceil((gap(from, to) + 1) / 60))), by = [...g.diary].sort((a, b) => Math.abs([...a.say].length - 32) - Math.abs([...b.say].length - 32)).slice(0, Math.max(n, 12)).sort((a, b) => (a.day < b.day ? -1 : 1)); for (const e of spread(by, n)) units.push({ at: whenOf(e.day) + 1, pages: [{ t: 'quote', s: e.say, q: app.room.nameOf(e.x.author) + '，' + dots(e.day), m: hand.mirror() ? 1 : null }] }); }
  units.sort((a, b) => a.at - b.at);
  // 分章：一個月一章；太薄的併到下一個月，最多六章
  const byMonth = new Map(); for (const u of units) { const k = time.dayKey(u.at).slice(0, 7), key = k < from.slice(0, 7) ? from.slice(0, 7) : k; byMonth.set(key, [...(byMonth.get(key) || []), u]); } let ch = [...byMonth].map(([k, us]) => ({ ks: [k], us, n: us.reduce((n, u) => n + u.pages.length, 0) }));
  while (ch.length > 6 || ch.some((c, i) => c.n < 2 && ch.length > 1 && i < 99)) { let i = ch.findIndex((c) => c.n < 2), j; if (i < 0) { i = 0; for (let k = 0; k + 1 < ch.length; k++) if (ch[k].n + ch[k + 1].n < ch[i].n + (ch[i + 1]?.n ?? 99)) i = k; j = i + 1; } else j = i + 1 < ch.length && (i === 0 || ch[i + 1].n <= ch[i - 1].n) ? i + 1 : i - 1; const [a, b] = i < j ? [i, j] : [j, i]; ch.splice(a, 2, { ks: [...ch[a].ks, ...ch[b].ks], us: [...ch[a].us, ...ch[b].us], n: ch[a].n + ch[b].n }); }
  const pages = [{ t: 'give', s: '', q: '' }], many = ch.length > 1 && !trip, events = [...f.news].filter((e) => e.w > 1); let over = Math.max(0, units.reduce((n, u) => n + u.pages.length, 0) + (many ? ch.length : 0) + 7 - (MOST - 2));
  if (many || units.filter((u) => u.name).length > 3) pages.push({ t: 'index' }); if (events.length >= 5 && w.num !== 0) pages.push({ t: 'line', h: '這段日子', ev: timeline(events, from, to) });
  ch.forEach((c, i) => { if (many) { const hero = heroOf(c.us, used); pages.push({ t: 'chapter', n: i + 1, h: monthName(c.ks), q: c.ks[0].slice(0, 4), ...(hero && { ph: [hero] }) }); } for (const u of c.us) for (const p of u.pages) { if (over > 0 && !u.name && u.pages.length === 1 && p.t !== 'quote') { over--; continue; } pages.push(p); } });
  if (w.num) { const nu = f.nums.slice(0, 7).map((u) => ({ l: u.l, v: u.u === 'day' ? dots(u.v).slice(5) : u.v, ...(u.u !== 'day' && { u: u.u }) })); if (nu.length > 2) pages.push({ t: 'nums', h: spanText(from, to) + '，數一數', nu }); const n = Math.min(366, gap(from, to) + 1), days = Array.from({ length: n }, (_, i) => f.days[plus(from, i)] || 0); if (days.filter(Boolean).length > 20 && n > 80) pages.push({ t: 'dots', h: '每一天', q: '一個點是一天，越大話越多', d1: from, dy: encode(days) }); }
  if (w.faces) { const ps = app.room.people.map((p) => p.id).sort(); if (ps.length > 1) for (let i = 0; i < Math.min(12, ps.length); i += 2) pages.push({ t: 'faces', who: ps.slice(i, i + 2) }); } pages.push({ t: 'end' });
  // 有些照片沒有記尺寸：讀一次；讀不到的就不放
  const need = pages.flatMap((p) => p.ph || []).filter((p) => !(p.w > 0 && p.h > 0)); await Promise.all(need.map(async (p) => { try { const im = await photoImg(p.b); p.w = im.naturalWidth; p.h = im.naturalHeight; } catch { p.b = null; } })); for (const p of pages) if (p.ph) p.ph = p.ph.filter((x) => x.b);
  const data = {}; pages.slice(0, MOST).forEach((p, i) => { data['p:' + newId()] = clean({ ...p, z: (i + 1) * 1024 }); }); return { title: (title || '').trim() || titleFor(from, to, trip), data, n: pages.length };
}
const clean = (p) => { for (const k in p) if (p[k] == null || p[k] === '' || (Array.isArray(p[k]) && !p[k].length)) delete p[k]; return p; };
/** 這一章的代表照片：章名頁用，跟裡面重複沒關係 */
function heroOf(us) { const l = us.flatMap((u) => u.pages).flatMap((p) => p.ph || []).filter((p) => p.w > 0); if (!l.length) return null; const p = [...l].sort((a, b) => Math.abs(asp(a) - .75) - Math.abs(asp(b) - .75))[0]; return { b: p.b, w: p.w, h: p.h }; }
/** 時間軸：重的先挑，最多九件，前後分散 */
export function timeline(events, from, to) { void from; void to; const top = [...events].sort((a, b) => b.w - a.w || a.at - b.at).slice(0, 14).sort((a, b) => a.at - b.at), l = spread(top, 9); return l.map((e) => ({ d: dots(e.day).slice(5), s: cut(e.text, 15) })); }
