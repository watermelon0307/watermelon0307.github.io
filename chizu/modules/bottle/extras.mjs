// 附在點子上的照片、錄音、來源。照片和錄音就是一般的檔案，連到這個點子：
// 在萬物頁加的這裡看得到，在這裡加的那邊也看得到，清空垃圾桶時也不會被當成沒人用的檔案。
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf, routeOf, iconOf } from '../../core/registry.mjs';
import { fmtShort, hm, today } from '../../core/time.mjs';
import { hostOf } from '../clipper/url.mjs';

const live = (id) => { const o = store.get(id); return o && !o.deletedAt && !store.veiled(o) ? o : null; };
/** 一個點子附了什麼 → { photos: [檔案], sounds: [檔案], sources: [{ id 或 url, title, icon, href }] } */
export function extrasOf(o) {
  if (o?.kind !== 'idea') return { photos: [], sounds: [], sources: [] };
  const near = store.linksOf(o.id).map((l) => ({ ...l, o: live(l.id) })).filter((l) => l.o), files = [...new Map(near.filter((l) => l.o.kind === 'media').map((l) => [l.o.id, l.o])).values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const from = near.filter((l) => l.dir === 'out' && l.rel === '來源' && l.o.kind !== 'media').map((l) => ({ id: l.o.id, title: titleOf(l.o), icon: iconOf(l.o), href: routeOf(l.o) }));
  return { photos: files.filter((m) => m.mediaType === 'image' && (m.blobId || m.url)), sounds: files.filter((m) => m.mediaType === 'audio' && m.blobId), sources: [...(o.url ? [{ url: o.url, title: o.urlTitle || hostOf(o.url), icon: 'link', href: o.url }] : []), ...from] };
}
export const extraWords = (x) => [x.photos.length && (x.photos.length > 1 ? `${x.photos.length} 張照片` : '照片'), x.sounds.length && (x.sounds.length > 1 ? `${x.sounds.length} 段錄音` : '錄音'), x.sources.length && '來源'].filter(Boolean);

const TO = (id) => ({ to: id, rel: '相關' }), linked = (o, id) => (o.links || []).some((l) => l.to === id);
/** 已經在相簿裡的照片，連原本那一張，不要多一份 */
function linkPhoto(id, { blobId, name, mime, size }) {
  const had = store.all('media').find((m) => m.blobId === blobId); if (had) return linked(had, id) ? had : store.update(had.id, { links: [...(had.links || []), TO(id)] });
  return store.create('media', { title: String(name || '照片').replace(/\.\w+$/, ''), mediaType: 'image', blobId, mime, size, links: [TO(id)] });
}
const linkSound = (id, { blobId, dur, transcript = [], name, mime, size }) => store.create('media', { title: name, mediaType: 'audio', from: 'bottle', blobId, duration: dur, mime, size, ...(transcript.length && { transcript }), links: [TO(id)] });
const linkSource = (id, s) => (s.url ? store.update(id, { url: s.url, urlTitle: s.title || '' }) : store.peek(id).links?.some((l) => l.to === s.id && l.rel === '來源') || store.update(id, (d) => { d.links = [...(d.links || []), { to: s.id, rel: '來源' }]; }));

export async function photoFiles(ids) { return Promise.all(ids.map(async (blobId) => { const b = await blobs.get(blobId); return { blobId, name: b?.name, mime: b?.mime, size: b?.size }; })); }
export async function soundFile({ blobId, dur, transcript }) { const b = await blobs.get(blobId); return { blobId, dur, transcript, name: `錄音 ${fmtShort(today())} ${hm()}`, mime: b?.mime, size: b?.size }; }

/** 還沒寫字時，用附的東西當名字，之後在清單裡才認得出來 */
const nameFrom = (p) => (p.sounds.map((s) => (s.transcript || []).map((l) => l.text).join('')).join(' ').trim() || (p.sounds.length ? '錄了一段聲音' : p.photos.length ? '拍下來的一個畫面' : p.sources[0]?.title || ''));
export const NONE = { photos: [], sounds: [], sources: [] };
/** 丟一個點子進瓶子，附的東西一起存；一次復原會全部收回 */
export function dropIdea({ content = '', color, links = [], ...parts }, label = '丟進靈感瓶') {
  const p = { ...NONE, ...parts }, text = (content.trim() || nameFrom(p)).slice(0, 1000); if (!text) throw new Error('點子是空的');
  return store.tx(label, () => { const o = store.create('idea', { content: text, ...(color && { color }), links }); attach(o.id, p); return store.peek(o.id); });
}
export function attach(id, parts, label = '附在點子上') {
  const p = { ...NONE, ...parts }; return store.tx(label, () => { p.photos.forEach((x) => linkPhoto(id, x)); p.sounds.forEach((x) => linkSound(id, x)); p.sources.forEach((x) => linkSource(id, x)); });
}
/** 從紙條上拿下來。檔案本身留著，還在檔案和相簿裡 */
export function detach(id, part) {
  return store.tx('從紙條上拿掉', () => { if (part.url && !part.kind) return store.update(id, { url: '', urlTitle: '' }); const drop = (a, b) => { const o = store.peek(a); if (o && linked(o, b)) store.update(a, { links: o.links.filter((l) => l.to !== b) }); }; drop(id, part.id); drop(part.id, id); });
}
