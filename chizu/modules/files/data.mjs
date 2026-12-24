// 檔案櫃的資料：有哪些檔案、誰在用、放在哪個資料夾。
// 檔案本體在 blobs；標籤、星號、備註、資料夾（folders）放在 media 物件。別的功能的附件沒有 media 物件，第一次加標籤時才建立。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { dateOf, today, addDays, nowISO } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { extOf } from '../../fmt/media.mjs';
import { typeOf, typeInfo, extFor, splitName, PLACES } from './types.mjs';
import { matches, needsText } from './rules.mjs';
import { aboutOf, loadAbout, textOf, loadTexts, forget, setAbout, sceneText } from './about.mjs';
import { LABELS } from './labels.mjs';

export const tick = signal(0), loaded = signal(false);
const files = new Map(), byId = new Map(), made = new Map(); let rows = [], extras = [], reading = null, timer = 0;
const metaOf = (v) => ({ id: v.id, name: v.name || '未命名', mime: v.mime || v.blob?.type || '', size: v.size ?? v.blob?.size ?? 0, at: v.at || '' });

/** 第一次用到時讀一次目錄（不讀內容），之後跟著改 */
export function load() {
  return (reading ||= (async () => {
    await Promise.all([db.scan('blobs', (v) => { files.set(v.id, metaOf(v)); }), loadAbout()]); build(); loaded.value = true;
    blobs.on(async (ids) => { ids = [].concat(ids); const got = await db.getMany('blobs', ids), gone = []; ids.forEach((id, i) => { if (got[i]) files.set(id, metaOf(got[i])); else { files.delete(id); gone.push(id); } }); if (gone.length) forget(gone); soon(); });
    store.on((e) => { if (e.type === 'change') keepNames(e.changes); soon(); });
  })());
}
const soon = () => { clearTimeout(timer); timer = setTimeout(build, 40); };

// ── 誰在用 ──
const cache = new WeakMap();
// 物件裡用到哪些檔案、是哪一個欄位在用。物件不會被改（改了就是新的一個），算過就能一直用。
// 芝芝在對話裡列出來、動過的檔案只是提到（said）：找過一次檔案，不該讓它們從此都變成「有人在用」。附在訊息裡的圖才算
function refsOf(o) {
  let out = cache.get(o); if (out) return out; out = new Map(); const add = (id, key) => { (out.get(id) || out.set(id, new Set()).get(id)).add(key); };
  const walk = (v, key, said) => { if (typeof v === 'string') { if (v.includes('blob_')) for (const [id] of v.matchAll(/blob_[0-9A-Z]{26}/g)) add(id, said ? 'said' : key); } else if (v && typeof v === 'object' && !ArrayBuffer.isView(v)) for (const k in v) walk(v[k], Array.isArray(v) ? key : k, said || (o.kind === 'chat' && v.t === 'step')); };
  walk(o, ''); cache.set(o, out); return out;
}
// 影片封面、聲音波形、模型預覽、封起來的膠囊、信件排版、掃描前的原圖是程式自己存的，剪貼簿的圖過幾天會自己清掉：都不列出來，只算空間
const MADE = { media: ['cover', 'peaks'], capsule: ['sealedId'], mail: ['htmlId'], scan: ['raw'] };
const isMade = (o, keys) => [...keys].every((k) => k === 'poster' || MADE[o.kind]?.includes(k));
// 顯示的名字一定帶副檔名：影音的標題沒有、貼上的圖沒有，都照檔案本身補上
const fullName = (o, f) => { const ext = extFor(f.name, f.mime), t = (o?.title || '').trim() || f.name; return !ext || (extOf(t) && typeOf(t) === typeOf(f.name, f.mime)) ? t : `${t}.${ext}`; };
function build() {
  clearTimeout(timer); const users = new Map(), mine = new Map(), auto = new Set(), binned = new Set(), old = new Map(); blobIdsIn(settings.dump(), auto);   // 頭像這種只有設定在用的，和自動做的一樣不列出來
  for (const o of store.everything()) for (const [id, keys] of refsOf(o)) { if (o.kind === 'media' && o.blobId === id) { if (!mine.has(id)) mine.set(id, o); else users.set(id, users.get(id) || []); } else if (isMade(o, keys)) auto.add(id); else (users.get(id) || users.set(id, []).get(id)).push({ id: o.id, kind: o.kind, said: keys.size === 1 && keys.has('said') }); }
  for (const o of store.everything({ trash: true })) for (const [id] of refsOf(o)) { if (o.kind === 'media' && o.blobId === id) binned.add(id); else old.set(id, (old.get(id) || 0) + 1); }
  rows = []; extras = []; byId.clear();
  for (const f of files.values()) {
    const obj = mine.get(f.id) || null, owners = (users.get(f.id) || []).filter((o) => !(obj && o.said)), name = fullName(obj, f), type = typeOf(name, f.mime), [base, ext] = splitName(name), a = aboutOf(f.id);
    const r = { ...f, name, title: name, base, ext: ext.toLowerCase(), type, obj, owners, old: old.get(f.id) || 0, tags: obj?.tags || [], star: !!obj?.pinned, mark: obj?.mark || '', use: obj?.fileUse || '', state: obj?.fileState || '', scene: obj?.scene || null, boxes: obj?.folders || [], note: obj?.note || '', w: a.w || obj?.w || 0, h: a.h || obj?.h || 0, secs: obj?.duration || a.secs || 0, taken: a.taken || '' }; byId.set(f.id, r);
    // 沒有登記、也沒有內容在用的不列出來：自動做的小圖、剪貼簿的圖、垃圾桶裡的、復原掉的。只算空間
    if (obj || owners.some((o) => o.kind !== 'clip')) rows.push(r); else extras.push(Object.assign(r, { bin: binned.has(f.id), auto: auto.has(f.id) || owners.length > 0 }));
  }
  rows.sort(SORT.new); tick.value++;
}
export const allRows = () => { tick.value; return rows; };
export const madeFiles = () => { tick.value; return extras; };
export const rowOf = (id) => byId.get(id) || (String(id).startsWith('media_') ? byId.get(store.peek(id)?.blobId) : null) || null;
export const withText = (r) => ({ ...r, text: [textOf(r.id), sceneText(r)].filter(Boolean).join('\n') });

// ── 資料夾 ──
export const boxes = () => store.all('filebox').slice().sort((a, b) => (a.order || 0) - (b.order || 0) || (a.createdAt < b.createdAt ? -1 : 1));
export const inBox = (box, list = allRows()) => (box.rule ? (needsText(box.rule) && loadTexts(), list.filter((r) => matches(box.rule, withText(r)))) : list.filter((r) => r.boxes.includes(box.id)));
export function newBox(title, more = {}) { return store.create('filebox', { title: title.trim() || '新資料夾', order: boxes().length + 1, ...more }, { label: '新增資料夾' }); }
export const allFileTags = () => { const n = new Map(); for (const r of allRows()) for (const t of r.tags) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-Hant')); };

// ── 列出來 ──
// 一次放進來的檔案時間都一樣，再照檔名排（IMG_2 在 IMG_10 前面），編號才不會倒過來
const words = new Intl.Collator('zh-Hant', { numeric: true }).compare, time = (a, b) => (a < b ? -1 : a > b ? 1 : 0), tie = (a, b) => words(a.name, b.name) || time(a.id, b.id);
export const SORT = { new: (a, b) => time(b.at, a.at) || tie(a, b), old: (a, b) => time(a.at, b.at) || tie(a, b), name: (a, b) => words(a.name, b.name) || time(a.at, b.at) || time(a.id, b.id), size: (a, b) => b.size - a.size || tie(a, b), taken: (a, b) => time(a.taken || a.at, b.taken || b.at) || tie(a, b) };
/** 最近一次放進來的那一批：一個接一個，前後差不到兩分鐘 */
export const latestOf = (l) => { const out = []; for (const r of [...l].sort(SORT.new)) { if (out.length && Date.parse(out.at(-1).at) - Date.parse(r.at) > 12e4) break; out.push(r); } return out.sort(SORT.old); };
export function placeRows(place, arg) {
  const all = allRows(); if (PLACES[place]) return all.filter((r) => PLACES[place].includes(r.type)); if (place === 'recent') { const from = addDays(today(), -14); return all.filter((r) => r.at && dateOf(r.at) >= from).slice(0, 200); }
  if (place === 'star') return all.filter((r) => r.star); if (place === 'free') return [...(free.value || [])].map(rowOf).filter(Boolean); if (place === 'tag') return all.filter((r) => r.tags.includes(arg)); if (place === 'mark') return all.filter((r) => r.mark === arg); if (LABELS[place]) return all.filter((r) => r[place] === arg); if (place === 'box') { const b = store.get(arg); return b ? inBox(b, all) : []; } return all;
}
/** 名字、標籤、用途、狀態、備註、圖片描述、用在哪裡，再來是文件裡的字 */
export function filterRows(list, { q = '', type = '', sort = 'new' } = {}) { const k = q.trim(); let l = type ? list.filter((r) => r.type === type) : list; if (k) l = l.filter((r) => has([r.name, r.note, r.use, r.state, sceneText(r), ...r.tags, ...r.owners.map((o) => store.peek(o.id)?.title || '')], k) || has(textOf(r.id), k)); return sort === 'new' && list === rows ? l : [...l].sort(SORT[sort] || SORT.new); }
/** 命中的是內容時，給前後一小段 */
export function snippet(id, q) { const k = q.trim(), at = (s) => (k ? s.toLowerCase().indexOf(k.toLowerCase()) : -1), t = [textOf(id), sceneText(rowOf(id))].find((s) => at(s) >= 0) || '', i = at(t); return i < 0 ? '' : (i > 18 ? '…' : '') + t.slice(Math.max(0, i - 18), i + 60).replace(/\s+/g, ' '); }

// ── 改 ──
const AV = ['audio', 'video'], titleFor = (type, name) => (AV.includes(type) ? splitName(name)[0] : name);
const freshObj = (r, more) => ({ title: titleFor(r.type, r.name), mediaType: r.type === 'image' || AV.includes(r.type) ? r.type : 'file', blobId: r.id, mime: r.mime, size: r.size, fileName: r.name, ...(!AV.includes(r.type) && { icon: typeInfo(r.type).icon }), ...more });
/** 這個檔案的 media 物件；沒有就建一個。連按兩下時畫面還沒更新，所以剛建的自己記著 */
export function objOf(id) { const r = rowOf(id); if (r?.obj && store.peek(r.obj.id)) return r.obj.id; const m = made.get(id); if (m && store.peek(m) && !store.peek(m).deletedAt) return m; if (!r) return null; const o = store.create('media', freshObj(r)); made.set(id, o.id); return o.id; }
export const change = (ids, make, label) => store.tx(label, () => [].concat(ids).map((id) => { const oid = objOf(id), o = oid && store.peek(oid), p = o && make(o, rowOf(id)); if (p) store.update(oid, p); return oid; }).filter(Boolean));
export const setStar = (ids, on) => change(ids, () => ({ pinned: on }), on ? '加星號' : '拿掉星號');
export const setMark = (ids, mark) => change(ids, () => ({ mark: mark || null }), mark ? '標上顏色' : '拿掉顏色');
export const addTags = (ids, tags, off = []) => change(ids, (o) => ({ tags: [...new Set([...(o.tags || []), ...tags])].filter((t) => !off.includes(t)) }), '改標籤');
/** 用途或狀態，各選一個；空的就是拿掉 */
export const setLabel = (ids, f, v) => change(ids, () => ({ [LABELS[f].field]: v || null }), v ? `${LABELS[f].name}：${v}` : `拿掉${LABELS[f].name}`);
export const putIn = (ids, boxId) => change(ids, (o) => ({ folders: [...new Set([...(o.folders || []), boxId])] }), `放進「${store.peek(boxId)?.title || '資料夾'}」`);
export const takeFrom = (ids, boxId) => change(ids, (o) => ({ folders: (o.folders || []).filter((b) => b !== boxId) }), '從資料夾拿出來');

/** 改名。list：[{ id, to }]。附件清單裡另外抄了一份檔名的（筆記的檔案區塊）一起改，不然兩邊名字不一樣 */
export function rename(list, label) {
  return store.tx(label || (list.length > 1 ? `改 ${list.length} 個檔名` : '改檔名'), () => {
    for (const { id, to } of list) { const r = rowOf(id), oid = objOf(id); if (!r || !oid) continue; store.update(oid, { title: titleFor(r.type, to), fileName: to }); for (const w of r.owners) { const o = store.peek(w.id), n = o && swapDeep(o, (x) => (typeof x === 'object' && x.name === r.name && Object.values(x).includes(id) ? { ...x, name: to } : x)); if (n && n !== o) store.update(w.id, topChanges(o, n), { keepTime: true }); } }
    return list.map((x) => x.id);
  });
}
// 檔案本身也記了檔名（下載、流程會用到）。跟著 media 物件走，復原時也會跟回來；太大的不重寫，省得整個檔案再存一次
let names = new Map(), nameTimer = 0;
function keepNames(changes) { for (const c of changes) { const o = c.after; if (o?.kind === 'media' && o.blobId && files.has(o.blobId) && c.before && c.before.title !== o.title) names.set(o.blobId, fullName(o, files.get(o.blobId))); } if (names.size) { clearTimeout(nameTimer); nameTimer = setTimeout(writeNames, 1200); } }
async function writeNames() { const todo = names; names = new Map(); for (const [id, name] of todo) { const f = files.get(id); if (!f || f.name === name || f.size > 20e6) continue; const rec = await db.get('blobs', id).catch(() => null); if (rec) { await db.write('blobs', [{ ...rec, name }]).catch(() => {}); files.set(id, { ...f, name }); } } }

/** 刪除＝連同標籤、備註移到垃圾桶。有人在用的不能刪，要先到那邊拿掉 → { removed, blocked } */
export function removeFiles(ids) {
  const list = [].concat(ids).map(rowOf).filter(Boolean), blocked = list.filter((r) => r.owners.length), go = list.filter((r) => !r.owners.length);
  if (go.length) store.tx(go.length > 1 ? `刪除 ${go.length} 個檔案` : `刪除「${go[0].name}」`, () => store.remove(go.map((r) => objOf(r.id)))); return { removed: go, blocked };
}

// ── 換掉一個檔案，所有用到它的地方一起改 ──
const isPlain = (v) => v && typeof v === 'object' && !ArrayBuffer.isView(v) && !(v instanceof Blob);
export function swapDeep(v, fn) { if (Array.isArray(v)) { let out = v; v.forEach((x, i) => { const n = isPlain(x) || typeof x === 'string' ? swapDeep(x, fn) : x; if (n !== x) { if (out === v) out = v.slice(); out[i] = n; } }); return out; } if (!isPlain(v)) return typeof v === 'string' ? fn(v) : v; let out = v; for (const k of Object.keys(v)) { const x = v[k], n = isPlain(x) || typeof x === 'string' ? swapDeep(x, fn) : x; if (n !== x) { if (out === v) out = { ...v }; out[k] = n; } } return fn(out); }
export const topChanges = (a, b) => Object.fromEntries(Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => [k, b[k]]));
export const swapper = (pairs) => { const re = /(?:blob|media)_[0-9A-Z]{26}/g; return (v) => (typeof v === 'string' && /(?:blob|media)_/.test(v) ? v.replace(re, (id) => pairs.get(id) || id) : v); };
/**
 * pairs：Map（舊 id → 新 id）。內容、設定、舊版本裡的引用全部改過去；整件事是一步可以復原的操作。
 * before、after 在同一步裡先做、後做（可以補 pairs 和 skip）；skip 是不要動的物件 → { count: 改了幾個地方, step, undo }
 */
export async function repoint(pairs, label, { before = () => {}, after = () => {}, skip = new Set() } = {}) {
  let count = 0; const fn = swapper(pairs), uses = (v) => { const s = JSON.stringify(v) || ''; return /(?:blob|media)_/.test(s) && [...pairs.keys()].some((id) => s.includes(id)); };
  store.tx(label, () => { before(); for (const o of [...store.everything(), ...store.everything({ trash: true })]) { if (skip.has(o.id) || !uses(o)) continue; const p = topChanges(o, swapDeep(o, fn)); delete p.id; if (Object.keys(p).length) { store.update(o.id, p, { keepTime: true }); count++; } } after(); }); const step = store.lastTx;
  const kept = Object.entries(settings.dump()).filter(([, v]) => uses(v)); for (const [k, v] of kept) settings.set(k, swapDeep(v, fn));
  const olds = []; await db.scan('versions', (v) => { if (!skip.has(v.obj) && uses(v.data)) olds.push(v); }); if (olds.length) await db.write('versions', olds.map((v) => ({ ...v, data: swapDeep(v.data, fn) })));
  return { count, step, undo: () => { store.undoStep(step); for (const [k, v] of kept) settings.set(k, v); if (olds.length) db.write('versions', olds).catch(() => {}); } };
}
/** 用新的內容換掉一個檔案（壓縮、轉檔）：標籤與引用跟著走，舊的進垃圾桶，還換得回來 */
export async function replaceFile(id, blob, name) {
  const r = rowOf(id), to = await blobs.put(blob, { name }), a = aboutOf(id); if (a.taken) setAbout(to, { taken: a.taken }); let own, bin; files.set(to, metaOf({ id: to, name, blob, mime: blob.type, size: blob.size, at: nowISO() }));
  const res = await repoint(new Map([[id, to]]), `換成「${name}」`, { before: () => { own = objOf(id); }, after: () => { store.update(own, { title: titleFor(r.type, name), fileName: name, size: blob.size, mime: blob.type }); bin = store.create('media', freshObj(r, { note: `換成「${name}」之前的檔案` })).id; store.remove(bin); } });
  return { ...res, id: to, bin, saved: r.size - blob.size };
}

// ── 放進來 ──
export const job = signal(null);                                             // { label, done, total, name, stop }：整批工作的進度，換頁也看得到
export async function withJob(label, total, fn) { const ctl = new AbortController(); job.value = { label, done: 0, total, name: '', stop: () => ctl.abort() }; try { return await fn({ signal: ctl.signal, step: (done, name = '') => { if (job.peek()) job.value = { ...job.peek(), done, name }; } }); } finally { job.value = null; } }
const roomFor = async (n) => { const e = await db.estimate(); return !e.quota || e.quota - e.used > n * 1.05; };
// 內容一樣的已經有了就不再存一份；只有大小一樣的才需要真的比對。同一批裡面重複的照樣放進來，要不要合併讓使用者在「重複與相似」決定
async function twinOf(f, signal, had) {
  const near = f.size ? rows.filter((r) => r.size === f.size && had.has(r.id)) : []; if (!near.length) return { hash: '' }; const { hashBlob } = await import('./hash.mjs'), hash = await hashBlob(f, { signal });
  for (const r of near) { let h = aboutOf(r.id).hash; if (!h) { const b = await blobs.blob(r.id); if (!b) continue; h = await hashBlob(b, { signal }); setAbout(r.id, { hash: h }); } if (h === hash) return { hash, same: r }; } return { hash };
}
async function addOne(f, { boxId, tags, from, signal, merge, had }) {
  const { hash, same } = await twinOf(f, signal, had); if (same) { if (boxId) putIn([same.id], boxId); if (tags.length) addTags([same.id], tags); return { same: same.id }; }
  const name = f.name || '貼上的檔案', type = typeOf(name, f.type), more = { ...(boxId && { folders: [boxId] }), ...(tags.length && { tags }), ...(from && { from }) }, lib = AV.includes(type) ? await addMedia(f) : null;
  const id = lib ? store.peek(lib).blobId : await blobs.put(f, { name }); files.set(id, metaOf({ id, name, mime: f.type, size: f.size, at: nowISO() }));
  const oid = lib || store.create('media', { ...freshObj({ id, name, type, mime: f.type, size: f.size }), ...more }, { label: '放進檔案', merge }).id; if (lib && Object.keys(more).length) store.update(lib, more, { undo: false }); made.set(id, oid);
  if (type === 'image') { const { exifDate, nameDate, readAt } = await import('./bits.mjs'), taken = exifDate(await readAt(f, 0, 262144)) || nameDate(name); if (taken) setAbout(id, { taken }); } if (hash) setAbout(id, { hash }); return { id, oid };
}
/** 放一批檔案 → { ids（blob id）, same（已經有的）, failed:[{ name, why }], stopped, undo（復原用的步驟 id） } */
export async function addFiles(list, { boxId, tags = [], from = '', signal, step = () => {} } = {}) {
  await load(); const out = { ids: [], same: [], failed: [], stopped: false, undo: null }, news = [], merge = 'files' + Date.now(), had = new Set(files.keys()); if (!(await roomFor(list.reduce((n, f) => n + f.size, 0)))) throw new Error('放不下：這台裝置剩下的空間不夠。先到「空間」清一些檔案，再放一次。');
  for (const [i, f] of list.entries()) {
    if (signal?.aborted) { out.stopped = true; break; } step(i, f.name);
    try { const r = await addOne(f, { boxId, tags, from, signal, merge, had }); if (r.same) out.same.push(r.same); else { out.ids.push(r.id); news.push(r.oid); } } catch (e) { if (e.name === 'AbortError') { out.stopped = true; break; } out.failed.push({ name: f.name, why: /quota|空間/i.test(e.name + e.message) ? '這台裝置的空間不夠' : e.message || '讀不出來' }); }
  }
  build(); if (news.length) out.undo = store.addUndo(news.length > 1 ? `放進 ${news.length} 個檔案` : '放進檔案', () => store.remove(news)); return out;
}
// 影音交給影音庫加：封面、長度、字幕都由它處理。它收不了的（完全打不開）就當一般檔案留著
async function addMedia(f) { try { const { addFile } = await import('../media/data.mjs'); return (await addFile(f)).id; } catch { return null; } }
export const fileOf = async (r) => { const b = r.blob || (await blobs.blob(r.id)); if (!b) throw new Error('這個檔案不在這台裝置上。在原本的裝置同步一次，或重新放進來。'); return new File([b], r.name, { type: b.type || r.mime }); };

/** 給整理用的樣子：名字、內容、哪個專案在用（筆記或任務掛在專案下也算） */
export const forTidy = (r) => ({ id: r.id, name: r.name, type: r.type, taken: r.taken, text: textOf(r.id), projects: [...new Set(r.owners.map((o) => { const x = store.peek(o.id); return x?.kind === 'project' ? x : store.peek(x?.projectId); }).filter((p) => p?.kind === 'project' && !p.deletedAt).map((p) => p.title))] });

// ── 沒人在用的 ──
export const free = signal(null);                                            // Set（檔案 id）；要翻所有舊版本，所以打開那一頁才算
// 使用者整理過的（標籤、用途、狀態、資料夾、星號、備註、圖片描述）不算沒人在用；影音庫裡的影片本身就是內容
const kept = (r) => r.owners.length || r.star || r.mark || r.use || r.state || r.scene || r.tags.length || r.boxes.length || r.note || (r.obj && AV.includes(r.type));
/** 沒有任何內容、舊版本、設定在用，也沒整理過的檔案。鎖起來的筆記看不到裡面，要先告訴使用者 → { rows, locked } */
export async function leftovers(now = Date.now()) {
  await load(); const { filesInUse } = await import('../trash/used.mjs'), own = rows.filter((r) => r.obj && !kept(r)), { used } = await filesInUse(new Set(own.map((r) => r.obj.id)));
  const list = [...files.values()].filter((f) => { const r = byId.get(f.id); return !used.has(f.id) && !(r && kept(r)) && (r?.obj || Date.parse(f.at) < now - 36e5); });   // 沒登記的要放超過一小時：可能正在寫的筆記還沒存
  free.value = new Set(list.map((f) => f.id)); return { rows: list.map((f) => byId.get(f.id) || { ...f, title: f.name, type: typeOf(f.name, f.mime), owners: [], tags: [], boxes: [] }), locked: store.all('note').filter((n) => n.sealed).length };
}
