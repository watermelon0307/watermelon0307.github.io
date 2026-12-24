// 物件之間的關係：直接連起來的、資料裡寫到的（參加的人、店名、負責人）、筆記裡提到的，全部收成幾組。
// 純計算：src = { get(id), all(kind), text(o), kindOf(o), into(id), trips?()→每趟旅行到過哪些地方（見 data.mjs） }，測試和畫面共用同一套。
import { inverseOf, isPlainRel } from './names.mjs';

const clean = (s) => String(s || '').trim().toLowerCase().replace(/\s+/g, ''), val = (x) => (typeof x === 'string' ? x : x?.value || '');
export const namesOf = (o) => [...new Set([o.title, o.nick, ...(o.aliases || [])].map((s) => String(s || '').trim()).filter((s) => s.length > 1))];
const phoneKey = (v) => String(v || '').replace(/\D/g, '').slice(-9), day = (v) => (v ? String(v).slice(0, 10) : null);
// 英文名字要整個字相同，「An」不能算進「Andy」
const mentions = (text, names) => { if (!text) return false; const low = text.toLowerCase(); return names.some((n) => { const k = n.toLowerCase(), i = low.indexOf(k); if (i < 0) return false; if (!/^[\x20-\x7e]+$/.test(k)) return true; return new RegExp(`(^|[^a-z0-9])${k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z0-9]|$)`).test(low); }); };

const isWho = (w, me) => !!w && (w.personId === me.id || w.id === me.id || (!w.personId && me.names.some((n) => clean(n) === clean(w.name || w.title || w))));
const atPlace = (v, me) => { const t = clean(v?.name || v); return t.length > 1 && (me.names.some((n) => t.includes(clean(n))) || (me.address && t.includes(clean(me.address)))); };
const near = (o, me) => me.lat != null && o.lat != null && Math.hypot((o.lat - me.lat) * 111000, (o.lng - me.lng) * 111000 * Math.cos((me.lat * Math.PI) / 180)) < 150;
// 每一種東西「自己的欄位」怎麼和人、地點有關
const FIELD = {
  person: {
    event: (x, me) => (x.participants || []).some((w) => isWho(w, me)) && {}, gathering: (x, me) => (x.guests || []).some((w) => isWho(w, me)) && {},
    task: (x, me) => (x.assignee === me.id || me.names.includes(x.assignee)) && { rel: '負責的事' },
    expense: (x, me) => (x.personId === me.id || isWho(x.person, me) || (x.split?.parts || []).some((w) => isWho(w, me))) && {},
    mail: (x, me) => me.emails.size > 0 && (x.msgs || []).some((m) => [m.from, ...(m.to || []), ...(m.cc || [])].some((a) => me.emails.has(a?.email))) && {},
    record: (x, me) => x.props?.type === 'gift' && (x.props.person === me.id || [].concat(x.props.person || []).includes(me.id) || isWho(x.props.forName, me)) && { group: 'gift', rel: '想送他的' },
    letter: (x, me) => isWho(x.toName || x.to, me) && {}, media: (x, me) => (x.people || []).some((w) => w === me.id || isWho(w, me)) && {}, journal: (x, me) => (x.people || []).some((w) => w === me.id || isWho(w, me)) && {}, course: (x, me) => isWho(x.teacher, me) && { rel: '教的課' }
  },
  place: {
    event: (x, me) => atPlace(x.location, me) && {}, gathering: (x, me) => atPlace(x.place, me) && {}, expense: (x, me) => atPlace(x.shop, me) && {}, receipt: (x, me) => atPlace(x.shop, me) && {},
    media: (x, me) => (atPlace(x.place, me) || near(x, me)) && {}, journal: (x, me) => atPlace(x.place, me) && {}, person: (x, me) => (x.addresses || []).some((a) => me.address && clean(val(a)) === clean(me.address)) && { rel: '住在這裡的人' }, course: (x, me) => atPlace(x.room, me) && { rel: '在這裡上的課' }
  },
  book: { record: (x, me) => me.names.some((n) => clean(x.props?.book) === clean(n)) && {}, quote: (x, me) => me.names.some((n) => clean(x.book || x.source).includes(clean(n))) && {}, webclip: (x, me) => atPlace(x.source, me) && {} }
};
/** 這趟旅行哪幾天到過這個地方。排進哪一天的地方用那一天；只寫在城市清單裡的，算出發那天 */
function daysAt(trip, me) {
  const here = (p) => !!p && (atPlace(p, me) || near(p, me)), stops = trip.stops.filter((s) => here(s.title) || here(s.spot)), plans = trip.plans.filter((e) => atPlace(e.location, me) || atPlace(e.title, me));
  if (!stops.length && !plans.length && !trip.spots.some(here)) return null; const days = [...stops.map((s) => s.date), ...plans.map((e) => day(e.startAt))].filter(Boolean); return days.length ? [...new Set(days)].sort() : trip.start ? [trip.start] : [];
}
const WRITTEN = ['note', 'journal', 'idea', 'letter', 'webclip', 'quote', 'sticky', 'reflection', 'inbox'];      // 內文提到就算
export const GROUPS = {
  person: { name: '人', icon: 'users', of: { person: '認識的人', place: '常一起來的人', book: '相關的人', project: '一起做的人', course: '老師和同學' } }, event: { name: '行程', icon: 'calendar-blank', of: { person: '一起的行程', place: '在這裡的行程' } }, trip: { name: '旅行', icon: 'luggage', of: { place: '來這裡的旅行' } }, gift: { name: '禮物', icon: 'gift' }, note: { name: '筆記', icon: 'note-pencil', of: { person: '提到他的筆記', place: '提到這裡的筆記', book: '心得和摘錄' } },
  task: { name: '待辦', icon: 'check-square' }, photo: { name: '照片', icon: 'images', of: { person: '照片', place: '在這裡的照片' } }, media: { name: '影音', icon: 'film-strip' }, expense: { name: '花費', icon: 'coins', of: { person: '一起花的錢', place: '在這裡花的錢' } }, mail: { name: '信件', icon: 'envelope-simple' },
  place: { name: '地點', icon: 'map-pin', of: { person: '有關的地方' } }, project: { name: '專案', icon: 'kanban' }, course: { name: '課程', icon: 'graduation-cap' }, book: { name: '書', icon: 'book' }, work: { name: '作品', icon: 'palette' }, item: { name: '物品', icon: 'package' }, idea: { name: '靈感', icon: 'lightbulb' }, other: { name: '其他', icon: 'link-simple' }
};
const ORDER = { person: ['event', 'gift', 'note', 'photo', 'person', 'task', 'expense', 'mail'], place: ['trip', 'event', 'photo', 'expense', 'person', 'note'], book: ['person', 'note', 'course', 'event'], work: ['person', 'photo', 'media', 'project', 'note'], project: ['task', 'note', 'photo', 'media', 'person', 'event'], course: ['event', 'task', 'person', 'book', 'note'], item: ['place', 'person', 'photo', 'expense', 'note'], idea: ['photo', 'media', 'work', 'note'], event: ['person', 'place', 'photo', 'note', 'expense'] };
const KIND_GROUP = { event: 'event', gathering: 'event', holiday: 'event', task: 'task', habit: 'task', note: 'note', journal: 'note', webclip: 'note', quote: 'note', sticky: 'note', reflection: 'note', letter: 'note', inbox: 'note', expense: 'expense', receipt: 'expense', mail: 'mail', person: 'person', place: 'place', project: 'project', goal: 'project', course: 'course', textbook: 'book', idea: 'idea', canvas: 'work', dance: 'work', board: 'work' };
const groupOf = (x, src) => (x.kind === 'media' ? (x.mediaType === 'image' ? 'photo' : 'media') : x.kind === 'record' ? { book: 'book', work: 'work', item: 'item', place: 'place', idea: 'idea' }[src.kindOf(x)] || 'other' : KIND_GROUP[x.kind] || 'other');
export const whenOf = (x) => x.startAt || x.date || x.due || x.msgs?.[x.msgs.length - 1]?.at || x.at || x.takenAt || (x.kind === 'task' ? x.doneAt : null) || null;

/** 一個物件的所有關係 → [{ key, name, icon, items:[{ id, o, rel, when, note, sum, how }] }]。how：link 連起來的／field 資料裡的／text 內文提到 */
export function relationsOf(o, src) {
  if (!o) return []; const type = src.kindOf(o), me = { ...o, names: namesOf(o), emails: new Set((o.emails || []).map((e) => clean(val(e))).filter(Boolean)) }, found = new Map();
  const add = (x, more) => { if (!x || x.id === o.id || x.deletedAt || x.kind === 'collection') return; const old = found.get(x.id); if (old) { if (isPlainRel(old.rel) && !isPlainRel(more.rel)) old.rel = more.rel; if (more.group) old.group = more.group; if (more.how === 'link') old.how = 'link'; if (more.days) Object.assign(old, { days: more.days, when: more.when }); return; } found.set(x.id, { id: x.id, o: x, when: whenOf(x), sum: x.kind === 'expense' ? +x.amount || 0 : 0, rel: '', how: 'link', ...more }); };
  for (const l of o.links || []) add(src.get(l.to), { rel: l.rel || '相關', how: 'link' });
  for (const { from, link } of src.into(o.id)) add(from, { rel: inverseOf(link.rel, link.back), how: 'link' });
  for (const [kind, read] of Object.entries(FIELD[type] || {})) for (const x of src.all(kind)) { const hit = read(x, me); if (hit) add(x, { how: 'field', ...hit }); }
  if (type === 'place') for (const t of src.trips?.() || []) { const days = daysAt(t, me); if (!days) continue; add(t.o, { group: 'trip', how: 'field', when: days[0] || null, days }); if (found.get(t.mirror)?.how === 'field') found.delete(t.mirror); }       // 日曆上「整趟」那一條和旅行是同一件事
  // 專案、課程這種用欄位掛上去的
  if (['project', 'course'].includes(o.kind)) for (const kind of ['task', 'event', 'expense', 'note', 'media']) for (const x of src.all(kind)) if (x.projectId === o.id || x.courseId === o.id) add(x, { how: 'field' });
  if (me.names.length) for (const kind of WRITTEN) for (const x of src.all(kind)) if (!found.has(x.id) && mentions(src.text(x), me.names)) add(x, { rel: '提到', how: 'text' });
  if (type === 'place') for (const w of companions([...found.values()], src)) add(w.o, { how: 'field', rel: `${w.n} 次`, count: w.n });
  const groups = new Map(); for (const it of found.values()) { const key = it.group || groupOf(it.o, src); (groups.get(key) || groups.set(key, []).get(key)).push(it); }
  if (o.gifts?.length) { const l = groups.get('gift') || groups.set('gift', []).get('gift'); for (const g of o.gifts) l.push({ id: g.id, gift: g, o: g.objectId ? src.get(g.objectId) : null, rel: g.dir === 'in' ? '他送的' : '送他的', when: g.date || null, note: g.note, sum: +g.price || 0, how: 'own' }); }
  const order = [...(ORDER[type] || []), ...Object.keys(GROUPS)], rank = (k) => { const i = order.indexOf(k); return i < 0 ? 99 : i; };
  return [...groups].map(([key, items]) => ({ key, name: GROUPS[key].of?.[type] || GROUPS[key].name, icon: GROUPS[key].icon, items: items.sort((a, b) => (key === 'person' ? (b.count || 0) - (a.count || 0) : 0) || String(b.when || b.o?.updatedAt || '').localeCompare(String(a.when || a.o?.updatedAt || ''))) })).sort((a, b) => rank(a.key) - rank(b.key));
}
// 去過這個地方的行程裡，還有誰
function companions(items, src) { const n = new Map(); for (const it of items) for (const w of it.o.participants || it.o.guests || []) { const p = (w.personId && src.get(w.personId)) || (w.name && src.all('person').find((x) => namesOf(x).some((s) => clean(s) === clean(w.name)))); if (p) n.set(p.id, { o: p, n: (n.get(p.id)?.n || 0) + 1 }); } return [...n.values()]; }

/** 上面那一行重點：去過幾次、上次是哪天、下次是哪天、花了多少 */
export function factsOf(groups, now) {
  const g = (k) => groups.find((x) => x.key === k)?.items || [], today = day(now), seen = [...g('event').filter((i) => i.when), ...g('trip').flatMap((i) => i.days.map((when) => ({ when })))].sort((a, b) => String(b.when).localeCompare(String(a.when))), past = seen.filter((i) => day(i.when) <= today), next = seen.filter((i) => day(i.when) > today), days = new Set(past.map((i) => day(i.when))), money = g('expense').reduce((s, i) => s + (i.o.type === 'in' ? 0 : i.sum), 0);
  return { times: days.size, last: past[0]?.when || null, next: next[next.length - 1]?.when || null, spent: Math.round(money), photos: g('photo').length, notes: g('note').length };
}
/** 時間線：有日期的全部排在一起，新的在上面 → [{ month, items }] */
export function timelineOf(o, groups) {
  const list = groups.flatMap((g) => g.items.filter((i) => i.when).map((i) => ({ ...i, group: g.key, icon: g.icon }))); for (const l of o.log || []) list.push({ id: l.id, log: l, when: l.at, icon: 'chat-circle', group: 'log' });
  if (o.boughtAt || o.props?.bought) list.push({ id: 'bought', text: '買的那天', when: o.boughtAt || o.props.bought, icon: 'shopping-bag' }); if (o.createdAt) list.push({ id: 'made', text: '加進芝芝', when: o.createdAt, icon: 'plus-circle' });
  const by = new Map(); for (const i of list.sort((a, b) => String(b.when).localeCompare(String(a.when)))) { const m = String(i.when).slice(0, 7); (by.get(m) || by.set(m, []).get(m)).push(i); } return [...by].map(([month, items]) => ({ month, items }));
}
/** 局部圖譜：自己、連到的東西，還有它們彼此之間的線 */
export function graphOf(o, groups, src, max = 36) {
  const items = groups.flatMap((g) => g.items.slice(0, 12)).filter((i) => i.o).slice(0, max), ids = new Set([o.id, ...items.map((i) => i.o.id)]), edges = items.map((i) => ({ from: o.id, to: i.o.id, rel: isPlainRel(i.rel) ? '' : i.rel })), seen = new Set(edges.flatMap((e) => [`${e.from}|${e.to}`, `${e.to}|${e.from}`]));
  for (const i of items) for (const l of i.o.links || []) if (ids.has(l.to) && l.to !== o.id && !seen.has(`${i.o.id}|${l.to}`)) { seen.add(`${i.o.id}|${l.to}`); seen.add(`${l.to}|${i.o.id}`); edges.push({ from: i.o.id, to: l.to, rel: isPlainRel(l.rel) ? '' : l.rel }); }
  return { nodes: [o, ...items.map((i) => i.o)].filter((x, i, a) => a.findIndex((y) => y.id === x.id) === i), edges };
}
export const keyOfPhone = phoneKey;
