// 自己寫下的回憶，和封起來的時光膠囊
import { store } from '../../core/store.mjs';
import { blobIdsIn, blobs } from '../../core/blobs.mjs';
import { newId } from '../../core/id.mjs';
import { addDays, at, dateOf, diffDays, isDate, nowISO, toISO, today } from '../../core/time.mjs';
import { seal, trueNow, unseal } from '../post/seal.mjs';
import { fromB64, toB64 } from '../post/b64.mjs';
import { shrinkTo } from '../album/thumb.mjs';

export const CATS = [{ v: 'home', label: '搬家', icon: 'house' }, { v: 'school', label: '學校', icon: 'graduation-cap' }, { v: 'work', label: '工作', icon: 'briefcase' }, { v: 'love', label: '相遇', icon: 'heart' }, { v: 'trip', label: '旅行', icon: 'plane' }, { v: 'first', label: '第一次', icon: 'sparkles' }, { v: 'make', label: '作品', icon: 'pen-tool' }, { v: 'star', label: '其他', icon: 'star' }];
export const catOf = (m) => CATS.find((c) => c.v === m?.category) || CATS.at(-1);
export const memories = () => store.all('memory', { archived: false }).slice().sort((a, b) => ((a.date || a.createdAt) < (b.date || b.createdAt) ? 1 : -1));
export const lifeEvents = () => memories().filter((m) => m.life && m.date);
export function saveMemory(id, d, opts) { const title = (d.title ?? store.peek(id)?.title ?? '').trim(); if (!title) throw new Error('寫一下發生了什麼'); const data = { ...d, title }; return id ? store.update(id, data, { label: `修改「${title}」`, ...opts }) : store.create('memory', data, { label: `記下「${title}」`, ...opts }); }

// ---------- 時光膠囊 ----------
// 信和照片在封起來的那一刻就加密，沒有加密過的內容不會存進任何地方；膠囊外面只留名稱和日期。
export const capsules = () => store.all('capsule').slice().sort((a, b) => (a.openAt < b.openAt ? -1 : 1));
export const stateOf = (c, now = Date.now()) => (c.state === 'opened' ? 'opened' : Date.parse(c.openAt) <= now ? 'ready' : 'sealed');
export const daysLeft = (c) => Math.max(0, diffDays(today(), dateOf(c.openAt)));
export const passed = (c) => { const a = Date.parse(c.sealedAt), b = Date.parse(c.openAt); return b > a ? Math.min(1, Math.max(0, (Date.now() - a) / (b - a))) : 1; };
async function pack(list) { const out = []; for (const x of list) { const b = typeof x === 'string' ? await blobs.blob(x) : x; if (!b) continue; const s = (await shrinkTo(b, 1600, 0.82))?.blob || b; out.push({ mime: s.type || 'image/jpeg', data: toB64(await s.arrayBuffer()) }); } return out; }
// 一整則筆記封進去：內容照原樣，用到的圖和附件一起帶著，打開那天才會是完整的一則
const LEAVE = new Set(['id', 'kind', 'createdAt', 'updatedAt', 'deletedAt', 'version', 'taskId', 'folderId', 'spaceId', 'pinned', 'archived', 'review', 'draft', 'daily', 'sample', 'syncStatus']), MAX = 40e6;
async function packNote(id) {
  const n = store.peek(id); if (!n || n.kind !== 'note' || n.deletedAt) throw new Error('找不到這則筆記。'); if (n.sealed) throw new Error('這則筆記上了鎖，先拿掉鎖才能封進膠囊。');
  const body = Object.fromEntries(Object.entries(n).filter(([k]) => !LEAVE.has(k))), files = []; let size = 0;
  for (const f of blobIdsIn(body)) { const r = await blobs.get(f); if (!r) continue; const b = /^image\/(jpeg|png|webp|heic)/.test(r.mime) ? (await shrinkTo(r.blob, 2400, 0.86))?.blob || r.blob : r.blob; if ((size += b.size) > MAX) throw new Error('這則筆記的附件加起來超過 40 MB，先拿掉幾個大的再封。'); files.push({ id: f, name: r.name, mime: b.type || r.mime, data: toB64(await b.arrayBuffer()) }); }
  return { body, files };
}
/** 打開的那天：附件用原本的編號放回檔案庫（還在的就不用再放），得到可以直接新增的筆記欄位。打開幾次都只有一份 */
async function unpackNote({ body, files }) { for (const f of files) if (!(await blobs.get(f.id))) await blobs.put(new Blob([fromB64(f.data)], { type: f.mime }), { name: f.name, id: f.id }); return structuredClone(body); }
export async function makeCapsule({ title, text = '', photos = [], date, pass = '', note = null }, more) {
  if (!text.trim() && !photos.length && !note) throw new Error('放一點東西進去：寫幾句話，或放一張照片'); if (!isDate(date)) throw new Error('選一下哪天打開'); if (date <= today() && !more?.sample) throw new Error('打開的日子要在明天以後');
  const id = newId('capsule'), openAt = toISO(at(date, '09:00')), sealed = await seal({ v: 1, text: text.trim(), photos: await pack(photos), ...(note && { note: await packNote(note) }), wroteAt: nowISO() }, { id, openAt, pass }), sealedId = await blobs.put(new Blob([JSON.stringify(sealed)], { type: 'application/json' }), { name: '時光膠囊' });
  return (more?.create || ((k, d) => store.create(k, d, { label: '封起時光膠囊' })))('capsule', { id, title: title?.trim() || `給 ${date.slice(0, 4)} 年的我`, openAt, sealedAt: nowISO(), sealedId, pass: !!pass.trim(), state: 'sealed', visibility: 'private', count: photos.length, ...(note && { hasNote: true }), ...more?.data });
}
/** 打開：還沒到時間、密語不對都會丟出白話的錯誤 */
export async function openCapsule(c, pass = '') {
  const file = await blobs.blob(c.sealedId); if (!file) throw new Error('這個膠囊的內容不在這台裝置上，先同步再試。'); const x = await unseal(JSON.parse(await file.text()), { id: c.id, openAt: c.openAt, pass }, await trueNow()); if (c.state !== 'opened') store.update(c.id, { state: 'opened', openedAt: nowISO() }, { label: '打開時光膠囊', undo: false });
  return { ...x, note: x.note ? await unpackNote(x.note) : null, photos: x.photos.map((p) => new Blob([fromB64(p.data)], { type: p.mime })) };
}
/** 封進去的那則筆記放回筆記裡 */
export const noteBack = (x) => store.create('note', x.note, { label: '從時光膠囊放回筆記' });
/** 打開之後留下來：變成一段回憶，照片放進相冊 */
export async function keepOpened(c, x) { const { bringIn } = await import('../album/bring.mjs'), files = x.photos.map((b, i) => new File([b], `${c.title} ${i + 1}.jpg`, { type: b.type })), r = files.length ? await bringIn(files, { takenAt: x.wroteAt }) : { ids: [], had: [] }; return saveMemory(null, { title: c.title, date: dateOf(x.wroteAt), note: x.text, photos: [...r.ids, ...r.had] }); }
export const PRESET = [['一年後', 365], ['三年後', 1096], ['十年後', 3653]].map(([label, n]) => ({ label, date: () => addDays(today(), n) }));
