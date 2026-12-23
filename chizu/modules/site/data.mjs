// 一個網站＝一個 site 物件，items 是要公開的東西，排在前面的先出現。
// item：{ id, type: 'note'|'work'|'link', slug, title, summary, date, section, hide }，筆記另有 ref，作品另有 images、text、role、tags、url
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { shortId } from '../../core/id.mjs';
import { today } from '../../core/time.mjs';
import { blocksToText, walk } from '../../fmt/blocks.mjs';

export const BLANK = { title: '', tagline: '', author: '', about: '', email: '', links: [], avatar: null, design: 'wall', palette: null, accent: null, font: null, items: [], baseUrl: '', noindex: false, connId: null, published: null };
export const sites = () => store.all('site', { archived: false });
/** 上了鎖、設了密碼、已經刪掉的筆記不能放到網路上 */
export const canPublish = (n) => !!n && n.kind === 'note' && !n.sealed && !n.secret && !n.deletedAt;
export const publicNotes = () => store.all('note', { archived: false }).filter(canPublish);

// 網址用英數字；中文標題改用日期，別人貼出去才不會變成一長串 %E6
export function slugFor(title, date, used) {
  const word = String(title || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48).replace(/-+$/, '');
  const base = word.replace(/[-\d]/g, '').length >= 3 ? word : (date || today()).slice(0, 10); let s = base, n = 2;
  while (used.has(s)) s = `${base}-${n++}`;
  used.add(s); return s;
}
export const cleanSlug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/-{2,}/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const usedBy = (site) => new Set(site.items.map((x) => x.slug).filter(Boolean));
const save = (site, items, label) => store.update(site.id, { items }, { label });

export function makeSite({ title, design = 'wall', ...more } = {}) { return store.create('site', { ...BLANK, title: (title || '').trim() || '我的網站', design, ...more }, { label: '做一個網站' }); }
/** 加筆記。已經放過的會跳過，回傳真的加了幾則 */
export function addNotes(site, ids) {
  const used = usedBy(site), has = new Set(site.items.map((x) => x.ref)), add = [...new Set(ids)].map((id) => store.peek(id)).filter((n) => canPublish(n) && !has.has(n.id));
  if (add.length) save(site, [...site.items, ...add.map((n) => ({ id: shortId(8), type: 'note', ref: n.id, slug: slugFor(titleOf(n), n.date || n.createdAt, used) }))], `放進 ${add.length} 則筆記`);
  return add.length;
}
export function addWorks(site, list) {
  const used = usedBy(site), made = list.map((w) => ({ id: shortId(8), type: 'work', title: '', summary: '', role: '', date: today(), tags: [], url: '', text: '', images: [], ...w })).map((w) => ({ ...w, slug: slugFor(w.title, w.date, used) }));
  save(site, [...site.items, ...made], made.length > 1 ? `放進 ${made.length} 件作品` : '放進作品'); return made;
}
export function addLink(site, { title, url, summary = '' }) { const x = { id: shortId(8), type: 'link', title, url, summary }; save(site, [...site.items, x], '放進連結'); return x; }
export const patchItem = (site, id, patch, label = '修改') => save(site, site.items.map((x) => (x.id === id ? { ...x, ...patch } : x)), label);
export const dropItem = (site, id) => save(site, site.items.filter((x) => x.id !== id), '從網站拿掉');
export function moveItem(site, id, to) { const list = site.items.filter((x) => x.id !== id), it = site.items.find((x) => x.id === id); if (!it) return; list.splice(Math.max(0, Math.min(to, list.length)), 0, it); save(site, list, '調整順序'); }

const firstImage = (n) => { let id = null; walk(n.blocks, (b) => { if (!id && b.type === 'image' && b.blobId) id = b.blobId; }); return id; };
/** 清單與版型共用的樣子：標題、摘要、日期、封面。筆記沒有另外改的，就跟著筆記走 */
export function entryOf(x) {
  if (x.type !== 'note') return { title: x.title || (x.type === 'work' ? '沒有名字的作品' : x.url), summary: x.summary || '', date: x.date || '', tags: x.tags || [], coverId: x.images?.[0]?.blob || null, ok: true };
  const n = store.get(x.ref); if (!canPublish(n)) return { title: x.title || (n ? titleOf(n) : '已經不在的筆記'), summary: '', date: '', tags: [], coverId: null, ok: false, why: n?.deletedAt || !n ? '筆記刪掉了' : '筆記上了鎖' };
  const text = blocksToText(n.blocks).replace(/\s+/g, ' ').trim();
  return { note: n, title: x.title || titleOf(n), summary: x.summary || (text.length > 90 ? text.slice(0, 90) + '…' : text), date: x.date || (n.date || n.createdAt || '').slice(0, 10), tags: n.tags || [], coverId: n.cover || firstImage(n), text, ok: true };
}
