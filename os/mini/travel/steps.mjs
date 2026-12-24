// 好友足跡的資料：一件一起做過的事（step），和每個人各自留在上面的腳印（print）。
//   step   title 做了什麼；data { date '2026-08-12'（只記得月份就 '2026-08'）, to 最後一天, place, who 有誰（沒寫＝大家）,
//                                photo { id, w, h }, from 哪個小程式 'wish'｜'memory'｜'watch'｜'travel', item 那一筆的編號 }
//   print  parent＝step，author＝誰的腳印；body 想說的話；data { sole 哪雙鞋, photo { id, w, h } }；標記 like＝在旁邊放一片葉子
// 一個人在一件事上只有一個腳印：編號由「事情＋人」算出來，兩支手機同時踩也不會變成兩個。
import { time } from '../../social/kit.mjs';
import { rpc, prefs } from '../../social/net.mjs';
import { MiniStore, marks } from '../store.mjs';
import { kin } from './common.mjs';
import { seasonOf, SEASONS } from './plants.mjs';
import { shoeOf } from './soles.mjs';

const TONES = ['t0', 't5', 't2', 't3', 't4', 't1', 't6', 't7'], SALT = 0x7a11;
export const isDate = (s) => /^\d{4}-\d{2}$/.test(s || '') || !Number.isNaN(time.fromKey(s));
/** 這件事在哪一天。資料壞掉就用寫下來的那天 */
export const dateOf = (x) => (isDate(x.data.date) ? x.data.date : time.dayKey(x.made));
export const msOf = (key) => time.fromKey(key.length === 7 ? key + '-01' : key);
export const monthOf = (x) => +dateOf(x).slice(5, 7);
export const season = (x) => seasonOf(monthOf(x));
/** 12.23、8.20–25、8 月 */
export function short(x) {
  const a = dateOf(x), b = x.data.to, [, m, d] = a.split('-').map(Number); if (!d) return m + ' 月';
  if (!isDate(b) || b.length < 10 || b <= a) return m + '.' + d; const [y2, m2, d2] = b.split('-').map(Number); return m + '.' + d + '–' + (m2 === m && y2 === +a.slice(0, 4) ? d2 : m2 + '.' + d2);
}
/** 2026 年 8 月 20 日到 25 日 */
export function full(x) {
  const a = dateOf(x), b = x.data.to, [y, m, d] = a.split('-').map(Number); if (!d) return y + ' 年 ' + m + ' 月';
  const one = y + ' 年 ' + m + ' 月 ' + d + ' 日'; if (!isDate(b) || b.length < 10 || b <= a) return one; const [y2, m2, d2] = b.split('-').map(Number);
  return one + '到 ' + (y2 !== y ? y2 + ' 年 ' : '') + (m2 !== m || y2 !== y ? m2 + ' 月 ' : '') + d2 + ' 日';
}
/** 新的在前 */
export const stepsOf = (s) => s.list('step').sort((a, b) => (dateOf(a) < dateOf(b) ? 1 : dateOf(a) > dateOf(b) ? -1 : b.made - a.made));

// ---------- 人 ----------
/** 每個人固定一個顏色：照編號排，兩邊看到的一樣 */
export const toneOf = (app, id) => { const all = app.room.people.map((p) => p.id).sort(), i = all.indexOf(id); return i < 0 ? 't7' : TONES[i % 8]; };
/** 那天有誰：有寫就照寫的（離開的不算），沒寫就是大家 */
export const whoOf = (app, x) => { const all = app.room.people.map((p) => p.id).sort(), who = (x.data.who || []).filter((id) => all.includes(id)); return who.length ? who : all; };
const sorted = new WeakMap();
/** 一件事上面的腳印。照事情分好放著，資料一變 store 會換一個 memo，這裡跟著重分：幾百件事、每件都要問的時候才不會慢 */
function printsIn(s, id) { let m = s.memo && sorted.get(s.memo); if (!m) { m = new Map(); for (const p of s.list('print')) { const l = m.get(p.parent); if (l) l.push(p); else m.set(p.parent, [p]); } if (s.memo) sorted.set(s.memo, m); } return m.get(id) || []; }
export const printOf = (s, x, id) => printsIn(s, x.id).filter((p) => p.author === id).sort((a, b) => b.changed - a.changed)[0] || null;
/** 這件事上面的每一個腳印，[{ id, print｜null, gone }]。留過腳印但已經離開的人也還在 */
export function printsOf(app, x) {
  const who = whoOf(app, x), by = new Map(); for (const p of printsIn(app.store, x.id)) { const o = by.get(p.author); if (!o || o.changed < p.changed) by.set(p.author, p); }
  const all = [...who, ...[...by.keys()].filter((id) => !who.includes(id))]; return all.map((id) => ({ id, print: by.get(id) || null, gone: !app.room.people.some((p) => p.id === id) }));
}
/** 我也在、還沒留腳印的 */
export const mineMissing = (app, list) => list.filter((x) => whoOf(app, x).includes(app.me) && !printOf(app.store, x, app.me));
export const soleOf = (p, id) => p?.data.sole || shoeOf(id);
export const myShoe = (app) => prefs.peek('trail:sole') || shoeOf(app.me);
export const leaves = (p) => marks(p, 'like');

// ---------- 第幾天 ----------
/** 從哪一天開始算：自己定過的，或成為好友（群組建立）的那天；有更早的事就跟著往前 */
export function startOf(app, list = stepsOf(app.store)) { const set = isDate(app.config.since) ? app.config.since : time.dayKey(Date.parse(app.room.info.created_at) || Date.now()), old = list.length ? dateOf(list.at(-1)) : ''; const o = old.length === 7 ? old + '-01' : old; return o && o < set ? o : set; }
export const dayNo = (start, key) => time.dayGap(msOf(key), msOf(start)) + 1;
export const comma = (n) => String(n).replace(/\B(?=(\d{3})+$)/g, ',');
const plusYears = (key, n) => { const [y, m, d] = key.split('-').map(Number), t = new Date(y + n, m - 1, d); return time.dayKey(t.getMonth() === m - 1 ? t : new Date(y + n, 1, 28)); };
/** 走過的里程碑，新的在前：每滿一年、第 100、500、1000 天…… */
export function milestones(start, today) {
  const out = [], n = dayNo(start, today), at = (k) => { const d = new Date(msOf(start)); d.setDate(d.getDate() + k - 1); return time.dayKey(d); };
  for (const k of [100, 500]) if (k <= n) out.push({ date: at(k), big: comma(k), text: '第 ' + comma(k) + ' 天', rank: 1 }); for (let k = 1000; k <= n; k += 1000) out.push({ date: at(k), big: comma(k), text: '第 ' + comma(k) + ' 天', rank: 3 });
  for (let y = 1; plusYears(start, y) <= today; y++) out.push({ date: plusYears(start, y), big: y + ' 年', text: '滿 ' + y + ' 年', rank: 2 });
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}
/** 兩個星期內會遇到的：還有 9 天滿 3 年 */
export function ahead(start, today) {
  const n = dayNo(start, today), list = []; for (let y = 1; y < 90; y++) { const g = time.dayGap(msOf(plusYears(start, y)), msOf(today)); if (g >= 0) { list.push([g, '滿 ' + y + ' 年']); break; } }
  const k = n <= 100 ? 100 : n <= 500 ? 500 : Math.ceil(n / 1000) * 1000; list.push([k - n, '走到第 ' + comma(k) + ' 天']); const [g, t] = list.sort((a, b) => a[0] - b[0])[0];
  return g > 14 ? '' : g ? '再 ' + g + ' 天就' + t : '今天' + t;
}

// ---------- 數字 ----------
const plainName = (t) => String(t || '').normalize('NFKC').replace(/\s+/g, ' ').trim();
/** 去過的地方：次數多的在前 */
export function placesOf(list) { const m = new Map(); for (const x of list) { const n = plainName(x.data.place), k = n.toLowerCase(); if (!k) continue; const o = m.get(k) || { name: n, list: [] }; o.list.push(x); m.set(k, o); } return [...m.values()].sort((a, b) => b.list.length - a.list.length || (dateOf(a.list[0]) < dateOf(b.list[0]) ? 1 : -1)); }
/** 每個月幾件。從開始那個月到這個月，最多往回 most 個月 */
export function monthly(list, start, today, most = 24) {
  const out = [], by = new Map(); for (const x of list) { const k = dateOf(x).slice(0, 7); by.set(k, (by.get(k) || 0) + 1); }
  let [y, m] = today.split('-').map(Number); const first = start.slice(0, 7); while (out.length < most) { const k = y + '-' + String(m).padStart(2, '0'); if (k < first) break; out.push({ key: k, y, m, n: by.get(k) || 0 }); if (!--m) { m = 12; y--; } } return out.reverse();
}
export function numbers(app, list, today) {
  const y = today.slice(0, 4), all = list.filter((x) => printsOf(app, x).filter((p) => !p.gone).every((p) => p.print)).length, by = {}; for (const x of list) by[season(x)] = (by[season(x)] || 0) + 1;
  const top = Object.entries(by).sort((a, b) => b[1] - a[1]), days = [...new Set(list.map((x) => dateOf(x)))].filter((k) => k.length === 10).sort(); let gap = null; for (let i = 1; i < days.length; i++) { const n = time.dayGap(msOf(days[i]), msOf(days[i - 1])); if (n > (gap?.n || 0)) gap = { n, a: days[i - 1], b: days[i] }; }
  return { total: list.length, year: list.filter((x) => dateOf(x).startsWith(y)).length, all, season: top.length && (top.length === 1 || top[0][1] > top[1][1]) ? { key: top[0][0], name: SEASONS[top[0][0]][0], n: top[0][1] } : null, gap: gap && gap.n > 1 ? gap : null, prints: app.room.people.map((p) => ({ id: p.id, n: list.filter((x) => printOf(app.store, x, p.id)).length })) };
}

// ---------- 寫 ----------
/** 兩個編號合成一個 */
const mix = (a, b) => { const x = a.replace(/-/g, ''), y = b.replace(/-/g, ''), z = [...x].map((c, i) => (parseInt(c, 16) ^ parseInt(y[i], 16)).toString(16)).join(''); return [z.slice(0, 8), z.slice(8, 12), z.slice(12, 16), z.slice(16, 20), z.slice(20)].join('-'); };
/** 用算出來的編號新增；以前刪掉過就先復原，復原不了才換一個新的編號 */
async function put(s, kind, patch, id) {
  try { return await s.add(kind, patch, id); } catch (e) {
    if (e.code !== 'LINK_GONE') throw e; if (patch.parent) { await s.sync(); if (!s.get(patch.parent)) throw e; }
    try { await s.restore(id); if (s.get(id)) return await s.save(id, patch, { force: true }); } catch (x) { if (x.code === 'NET') throw x; } return s.add(kind, patch);
  }
}
/** 留下（或改）我的腳印 */
export async function leave(app, stepId, { body = '', sole, photo } = {}) {
  const s = app.store, x = s.get(stepId); if (!x) throw Object.assign(new Error('這件事已經被刪掉了'), { code: 'LINK_GONE' });
  const old = printOf(s, x, app.me), patch = { body: body.trim(), data: { sole: sole || myShoe(app), ...(photo !== undefined && { photo }) } }; if (old) return s.save(old.id, patch, { force: true });
  const made = await put(s, 'print', { parent: stepId, ...patch }, mix(stepId, app.me));
  return made.body === patch.body && made.data.sole === patch.data.sole ? made : s.save(made.id, patch, { force: true });
}

// ---------- 別的小程式裡，也是一起做過的 ----------
export const FROM = { wish: ['願望牆', '做到了'], memory: ['共同記憶', ''], watch: ['觀影清單', '看過了'], travel: ['旅行手帳', '回來了'] };
const shot = (d) => (d?.blob ? { id: d.blob, w: d.w, h: d.h } : null), skipKey = (app) => 'trail:skip:' + app.room.id;
const same = (a, b) => plainName(a).toLowerCase() === plainName(b).toLowerCase();
const HALL = /影城|影院|戲院|電影院|電影館|劇場|劇院|光點|威秀|秀泰|國賓|影展/;
const READ = {
  wish: ['wish', (x, app) => x.state === 'done' && { title: x.title, date: x.data.done, place: x.data.place, photo: shot(x.data), step: x.data.step, say: marks(x, 'say').find((m) => m.p === app.me)?.v?.t }],
  memory: ['memory', (x, app) => { const who = x.data.who || app.room.people.map((p) => p.id), yes = marks(x, 'agree').map((m) => m.p); return who.every((id) => yes.includes(id) || !app.room.people.some((p) => p.id === id)) && { title: x.title, date: x.data.date, place: x.data.place, who, photo: (x.data.photos || [])[0] || null, twin: x.data.from && x.data.item ? x.data.from + ':' + x.data.item : null, say: x.author === app.me ? x.body : '' }; }],
  watch: ['film', (x) => { const no = marks(x, 'seen').filter((m) => m.v?.no).map((m) => m.p), who = (x.data.with || []).filter((p) => !no.includes(p)); return x.data.day && who.length > 1 && { title: '看了《' + x.title + '》', date: x.data.day, place: HALL.test(x.data.at) ? x.data.at : '', who }; }],   // 在串流上看的不算去過哪裡
  travel: ['trip', (x, app, today) => (x.state === 'done' || (isDate(x.data.to) && x.data.to < today)) && { title: x.title || '去' + x.data.dest, date: x.data.from, to: x.data.to, place: x.data.dest, who: x.data.who, photo: x.data.photo ? { id: x.data.photo, w: 3, h: 4 } : null }]
};
/** 其他小程式裡一起做完、這條路上還沒有的。讀過的留在手機上，下次只問有變的 */
export async function offers(app) {
  const r = await rpc('mini_apps', { p_room: app.room.id }), use = r.apps.filter((a) => READ[a.app] && a.n).map((a) => a.app), today = time.dayKey(app.store.now()), out = [], seen = new Set(), people = app.room.people.map((p) => p.id);
  for (const key of ['wish', 'travel', 'watch', 'memory']) {
    if (!use.includes(key)) continue; const st = new MiniStore(app.room.id, key); try { await st.open(); for (const x of st.list(READ[key][0])) { const o = READ[key][1](x, app, today); if (!o || !isDate(o.date) || o.date > today) continue; const id = key + ':' + x.id; if (seen.has(o.twin)) continue; seen.add(id); out.push({ ...o, id, app: key, item: x.id, title: plainName(o.title).slice(0, 60), who: (o.who || []).filter((p) => people.includes(p)) }); } } catch (e) { if (e.code !== 'NET') console.warn('[trail]', key, e); } finally { st.close(); }
  }
  return out.sort((a, b) => (a.date < b.date ? 1 : -1));
}
/** 已經在路上的、說過不用的，拿掉。每次重畫都算一次，對方剛放進來的馬上就不見 */
export function waitingOffers(app, list) {
  if (!list?.length) return []; const s = app.store, no = new Set(prefs.peek(skipKey(app)) || []), have = s.list('step');
  return list.filter((o) => !no.has(o.id) && !s.get(o.step) && !have.some((x) => (x.data.from === o.app && x.data.item === o.item) || (o.twin && x.data.from + ':' + x.data.item === o.twin) || (dateOf(x) === o.date && same(x.title, o.title))));
}
export const skip = (app, ids) => prefs.set(skipKey(app), [...new Set([...(prefs.peek(skipKey(app)) || []), ...ids])].slice(-300));
/** 放進來，順便留下我的腳印（我在別的地方寫過的那句也帶過來） */
export async function accept(app, o) {
  const all = app.room.people.length, x = await put(app.store, 'step', { title: o.title, data: { date: o.date, to: o.to && o.to > o.date ? o.to : null, place: plainName(o.place).slice(0, 40) || null, who: o.who.length && o.who.length < all ? o.who : null, photo: o.photo || null, from: o.app, item: o.item } }, kin(o.item, SALT));
  if (!o.who.length || o.who.includes(app.me)) await leave(app, x.id, { body: (o.say || '').slice(0, 1000) }); return x;
}
