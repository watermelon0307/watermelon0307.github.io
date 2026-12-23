// 把關係的算法接上真正的資料。在畫面裡呼叫時，用到的資料一變就會跟著更新。
import { store } from '../../core/store.mjs';
import { kindInfo, titleOf } from '../../core/registry.mjs';
import { useMemo, computed } from '../../core/lib.mjs';
import { relationsOf } from './relate.mjs';
import { typeKey, refsOf, refsInto } from './types.mjs';
import { inverseOf } from './names.mjs';

export const src = {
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
