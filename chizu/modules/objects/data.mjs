// 把關係的算法接上真正的資料。在畫面裡呼叫時，用到的資料一變就會跟著更新。
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf, isOn } from '../../core/registry.mjs';
import { useMemo, computed } from '../../core/lib.mjs';
import { relationsOf } from './relate.mjs';
import { typeKey, refsOf, refsInto } from './types.mjs';
import { inverseOf } from './names.mjs';

// 旅行的資料直接讀，不載入那個模組的程式：這裡只要名字、日期和到過的地方
const rowsOf = (part) => { const c = store.all('collection').find((x) => x.system === 'travel' && x.part === part); return c ? store.all('record').filter((r) => r.collectionId === c.id) : []; }, flat = (r) => ({ ...r.more, ...r.props, title: r.title, o: r });
function trips() {
  const list = isOn('travel') ? rowsOf('trip').map(flat) : []; if (!list.length) return []; const stops = [...rowsOf('stop').map(flat), ...rowsOf('ticket').map(flat).filter((t) => t.type === 'stay' || t.type === 'show')], plans = store.all('event').filter((e) => e.tripId);
  // 日曆上「整趟」那一條的地點就是城市清單，不能當成每天的行程；排好時間的地方會在日曆上，日期以那邊為準
  return list.map((t) => ({ o: t.o, mirror: t.eventId || null, start: t.start || null, spots: [...(t.spots || []), ...String(t.place || '').split('、').filter(Boolean)], stops: stops.filter((s) => s.tripId === t.o.id).map((s) => ({ ...s, date: (s.eventId && day(store.get(s.eventId)?.startAt)) || s.date || null })), plans: plans.filter((e) => e.tripId === t.o.id && e.id !== t.eventId) }));
}
const day = (v) => (v ? String(v).slice(0, 10) : null);
export const src = {
  trips,
  get: (id) => { const o = store.get(id); return o && !o.deletedAt ? o : null; }, all: (kind) => store.all(kind), text: (o) => kindInfo(o.kind).text?.(o) || '', kindOf: typeKey,
  into: (id) => [...store.linksOf(id).filter((l) => l.dir === 'in').flatMap((l) => { const from = store.get(l.id), link = from?.links?.find((k) => k.to === id && (k.rel || '相關') === (l.rel || '相關')) || from?.links?.find((k) => k.to === id); return from && link ? [{ from, link }] : []; }), ...refsInto(id)]
};
const withRefs = (o) => { const refs = refsOf(o); return refs.length ? { ...o, links: [...(o.links || []), ...refs] } : o; };
export const relations = (o) => relationsOf(o && withRefs(o), src);
/** 畫面用：這個物件的所有關係（算一次就記住，資料變了才重算） */
export function useRelations(id) { const s = useMemo(() => computed(() => relations(src.get(id))), [id]); return s.value; }
export const mapUrl = (o) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(o.lat != null && !o.address ? `${o.lat},${o.lng}` : [o.title, o.address].filter(Boolean).join(' '))}`;
export const countLinks = (o) => (o.links?.length || 0) + store.linksOf(o.id).filter((l) => l.dir === 'in').length;

/** 連起來：back 是從對面看過來的叫法，有另外取名才需要存 */
export function connect(a, b, rel = '相關', back = '') {
  const from = store.peek(a), to = store.peek(b); if (!from || !to || a === b) throw new Error('這兩個連不起來'); const other = back.trim() || inverseOf(rel);
  return store.tx(`連起「${titleOf(from)}」和「${titleOf(to)}」`, () => { store.update(a, (d) => { d.links = [...(d.links || []).filter((l) => !(l.to === b && (l.rel || '相關') === rel)), { to: b, rel, ...(other !== inverseOf(rel) ? { back: other } : {}) }]; }); const mirror = (to.links || []).find((l) => l.to === a && inverseOf(l.rel, l.back) === rel); if (mirror) store.update(b, (d) => { d.links = d.links.filter((l) => !(l.to === a && inverseOf(l.rel, l.back) === rel)); }); });
}
/** 拿掉兩邊之間叫這個名稱的連結（不管當初是從哪一邊連的） */
export function disconnect(a, b, rel) { return store.tx('拿掉關聯', () => { const drop = (id, to, test) => { const o = store.peek(id); if (o?.links?.some((l) => l.to === to && test(l))) store.update(id, (d) => { d.links = d.links.filter((l) => !(l.to === to && test(l))); }); }; drop(a, b, (l) => (l.rel || '相關') === rel); drop(b, a, (l) => inverseOf(l.rel, l.back) === rel); }); }
