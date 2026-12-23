// 照片與相簿。照片就是 media（檔案櫃、手帳、展覽都用同一張），相簿只存照片的 id。
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';

const NONE = [];
/** 會出現在照片牆上的：不含螢幕截圖、向量圖、圖片字幕，和使用者說不要放的 */
export const isPhoto = (o) => o.mediaType === 'image' && !!(o.blobId || o.url) && !o.shot && !o.boxes && !o.offWall && !/svg/.test(o.mime || '');
export const isShot = (o) => o.mediaType === 'image' && !!o.shot && !!o.blobId;
/** 拍的時間；照片記的是當地時間，所以日期直接看字串，不換算成這台裝置的時區 */
export const takenOf = (o) => o.takenAt || o.createdAt || '';
export const dayOf = (o) => takenOf(o).slice(0, 10);
export const clockOf = (o) => (o.takenAt?.length > 15 ? o.takenAt.slice(11, 16) : '');
const later = (a, b) => { const x = takenOf(a), y = takenOf(b); return x < y ? 1 : x > y ? -1 : a.id < b.id ? 1 : -1; };

let memo = { src: null, list: NONE, shots: NONE, byId: new Map() };
function read() {
  const src = store.all('media', { archived: false });
  if (memo.src !== src) { const list = src.filter(isPhoto).sort(later); memo = { src, list, shots: null, byId: new Map(list.map((o) => [o.id, o])) }; }
  return memo;
}
export const photos = () => read().list;
export const shots = () => { const m = read(); return (m.shots ||= m.src.filter(isShot).sort(later)); };
export const photoOf = (id) => { const o = store.get(id); return o && !o.deletedAt && o.mediaType === 'image' ? o : null; };
/** 給別的地方用：照片可能是 media 的 id，也可能只有檔案 id */
export const byBlob = (blobId) => photos().find((o) => o.blobId === blobId || o.edited?.blobId === blobId) || null;

/** 修過的顯示修過的那份，原檔一直留著 */
export const shownOf = (o) => (o ? o.edited?.blobId || o.blobId || o.url || null : null);
export function dimOf(o) { const e = o.edited; return e?.w ? [e.w, e.h] : [o.w || o.width || 4, o.h || o.height || 3]; }
export const ratioOf = (o) => { const [w, h] = dimOf(o); return Math.max(0.45, Math.min(3, w / h || 1.33)); };

// ── 誰、在哪裡 ──
export const nameOfWho = (p) => (p?.id && store.peek(p.id) ? titleOf(store.peek(p.id)) : p?.name || '');
export const keyOfWho = (p) => p.id || 'n:' + p.name;
/** 照片裡出現過的人，最多的在前 → [{ key, id, name, list, face }] */
export function people(list = photos()) {
  const m = new Map();
  for (const o of list) for (const p of o.people || NONE) { const name = nameOfWho(p); if (!name) continue; const k = keyOfWho(p); if (!m.has(k)) m.set(k, { key: k, id: p.id || null, name, list: [], face: null }); const w = m.get(k); w.list.push(o); if (!w.face && p.x !== undefined) w.face = { photo: o, x: p.x, y: p.y }; }
  return [...m.values()].map((w) => ({ ...w, face: w.face || { photo: w.list[0], x: 0.5, y: 0.4 } })).sort((a, b) => b.list.length - a.list.length || a.name.localeCompare(b.name, 'zh-Hant'));
}
export function spots(list = photos()) {
  const m = new Map(); for (const o of list) { const n = o.spot?.name; if (n) (m.get(n) || m.set(n, []).get(n)).push(o); }
  return [...m].map(([name, l]) => ({ name, list: l, lat: l.find((o) => Number.isFinite(o.spot.lat))?.spot.lat, lng: l.find((o) => Number.isFinite(o.spot.lng))?.spot.lng })).sort((a, b) => b.list.length - a.list.length);
}

// ── 相簿 ──
export const albums = () => store.all('photoalbum', { archived: false }).slice().sort((a, b) => (a.order || 0) - (b.order || 0) || b.createdAt.localeCompare(a.createdAt));
export function inAlbum(a) { const { byId } = read(); return (a?.items || NONE).map((id) => byId.get(id) || (store.peek(id) && !store.peek(id).deletedAt ? store.peek(id) : null)).filter(Boolean); }
export function coverOf(a) { const l = inAlbum(a); return l.find((o) => o.id === a.cover) || l[0] || null; }
export const newAlbum = (title, ids = [], more = {}) => store.create('photoalbum', { title: title.trim() || '新的相簿', items: [...new Set(ids)], ...more }, { label: '新增相簿' });
export function putIn(id, ids) { const a = store.peek(id); if (!a) return 0; const have = new Set(a.items), add = ids.filter((x) => !have.has(x)); if (add.length) store.update(id, { items: [...a.items, ...add] }, { label: `放進「${a.title}」` }); return add.length; }
export const takeOut = (id, ids) => { const a = store.peek(id), gone = new Set(ids); return store.update(id, { items: a.items.filter((x) => !gone.has(x)), ...(gone.has(a.cover) && { cover: null }) }, { label: `從「${a.title}」拿出來` }); };
export const albumsWith = (id) => albums().filter((a) => a.items.includes(id));

// ── 一次改很多張 ──
export const change = (ids, make, label) => store.tx(label, () => [].concat(ids).map((id) => { const o = store.peek(id), p = o && make(o); return p ? store.update(id, p) : o; }));
export const setFav = (ids, on) => change(ids, () => ({ pinned: on }), on ? '加到最愛' : '拿掉最愛');
export const addWho = (ids, who) => change(ids, (o) => ((o.people || NONE).some((p) => keyOfWho(p) === keyOfWho(who)) ? null : { people: [...(o.people || NONE), who] }), `標上${nameOfWho(who)}`);
export const setSpot = (ids, spot) => change(ids, () => ({ spot: spot || null }), spot ? `標上地點「${spot.name}」` : '拿掉地點');
export const addTags = (ids, tags) => change(ids, (o) => ({ tags: [...new Set([...(o.tags || NONE), ...tags])] }), '加標籤');
export const dropPhotos = (ids) => store.remove(ids, { label: ids.length > 1 ? `刪除 ${ids.length} 張照片` : '刪除照片' });

// ── 一頁在看的是哪些照片：檢視照片時才知道上一張下一張是誰 ──
export function listOf(scope = '') {
  const [k, ...r] = String(scope || '').split(':'), v = r.join(':');
  if (k === 'a') return inAlbum(store.get(v));
  if (k === 'fav') return photos().filter((o) => o.pinned);
  if (k === 'shots') return shots();
  if (k === 'who') return people().find((p) => p.key === v)?.list || NONE;
  if (k === 'where') return photos().filter((o) => o.spot?.name === v);
  if (k === 'day') return photos().filter((o) => dayOf(o) === v);
  return photos();
}
export const monthName = (k) => { const [y, m] = k.split('-'); return y === today().slice(0, 4) ? `${+m} 月` : `${y} 年 ${+m} 月`; };
export const whenLine = (o) => { const d = dayOf(o); if (!d) return ''; const w = '日一二三四五六'[new Date(d + 'T12:00').getDay()], c = clockOf(o); return `${d.slice(0, 4) === today().slice(0, 4) ? '' : d.slice(0, 4) + ' 年 '}${+d.slice(5, 7)} 月 ${+d.slice(8, 10)} 日 星期${w}${c ? ' ' + c : ''}`; };
