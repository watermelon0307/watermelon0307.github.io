// 剪貼簿的歷史與片語。自動留下的不進復原，過期的直接清掉；使用者自己刪的才進垃圾桶。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { blobs } from '../../core/blobs.mjs';
import { nowISO } from '../../core/time.mjs';
import { has } from '../../core/find.mjs';
import { copyText, toast } from '../../core/ui.mjs';
import { sense, secretLike, typeInfo } from './sense.mjs';

export const LIMIT = 200000, days = () => settings.get('clip.days', 30), most = () => settings.get('clip.max', 300);
// 全站的時間只記到秒；同一秒內連著複製兩樣也要分得出先後，所以另外記毫秒的 at
const stamp = () => ({ usedAt: nowISO(), at: Date.now() }), when = (c) => c.at || Date.parse(c.usedAt) || 0;
export const clips = () => store.all('clip').slice().sort((a, b) => when(b) - when(a) || (a.id < b.id ? 1 : -1));
export const phrases = () => store.all('phrase').slice().sort((a, b) => (b.usedAt || b.createdAt || '').localeCompare(a.usedAt || a.createdAt || ''));
export const filter = (list, { q = '', type = '' } = {}) => list.filter((c) => (!type || c.type === type) && (!q.trim() || has([c.text, typeInfo(c.type).name, c.from], q.trim())));
const headOf = (t) => t.trim().replace(/\s+/g, ' ').slice(0, 60);

/** 留一筆文字。一樣的不會多一筆，只是移到最前面 → { id, again, skipped:'' | 'empty' | 'long' | 'secret', why } */
export function keep(text, { from = '', html = '', force = false } = {}) {
  const t = String(text ?? '').replace(/\r\n?/g, '\n'); if (!t.trim()) return { skipped: 'empty' }; if (t.length > LIMIT) return { skipped: 'long' }; const why = !force && secretLike(t); if (why) return { skipped: 'secret', why };
  const same = store.all('clip').find((c) => c.text === t && !c.blobId); if (same) { touch(same.id); return { id: same.id, again: true }; }
  const o = store.create('clip', { title: headOf(t), text: t, ...(html && html.length < LIMIT && { html }), type: sense(t), from, ...stamp() }, { undo: false }); trim(); return { id: o.id };
}
export async function keepImage(blob, { from = '' } = {}) { const id = await blobs.put(blob, { name: `剪貼簿的圖片.${(blob.type.split('/')[1] || 'png').replace('jpeg', 'jpg')}` }), o = store.create('clip', { title: '圖片', text: '', type: 'image', blobId: id, from, ...stamp() }, { undo: false }); trim(); return { id: o.id }; }

// ── 清掉 ──
// 圖片檔跟著走；但已經被放進筆記或檔案櫃的那一張不能動
const freeBlobs = (list) => { const ids = list.map((c) => c.blobId).filter(Boolean); if (!ids.length) return; const rest = JSON.stringify([...store.everything(), ...store.everything({ trash: true })]); const gone = ids.filter((id) => !rest.includes(id)); if (gone.length) blobs.remove(gone); };
export async function erase(list) { if (!list.length) return 0; await store.destroy(list.map((c) => c.id)); freeBlobs(list); return list.length; }
/** 超過筆數、超過天數的清掉；釘住的一直留著 */
export function trim(now = Date.now()) { const loose = clips().filter((c) => !c.pinned), keepDays = settings.peek('clip.days', 30), edge = keepDays ? now - keepDays * 86400000 : 0, old = loose.filter((c, i) => i >= settings.peek('clip.max', 300) || when(c) < edge); if (old.length) erase(old).catch(() => {}); return old.length; }
export function drop(ids) { ids = [].concat(ids); store.remove(ids, { label: ids.length > 1 ? `刪除 ${ids.length} 筆剪貼` : '刪除剪貼' }); toast(ids.length > 1 ? `刪掉 ${ids.length} 筆` : '刪掉了', { icon: 'trash', undo: true }); }

// ── 拿出去 ──
/** 系統剪貼簿只收 PNG，別的格式先轉 */
async function pngOf(blob) { if (blob.type === 'image/png') return blob; const img = await createImageBitmap(blob), c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }); c.getContext('2d').drawImage(img, 0, 0); return new Promise((ok, no) => c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖轉不成可以複製的格式'))), 'image/png')); }
/** 帶格式的要連格式一起放回去，貼到別的地方才會一樣；plain 是只要文字 */
async function writeRich(c) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') return false;
  try { await navigator.clipboard.write([new ClipboardItem({ 'text/plain': new Blob([c.text], { type: 'text/plain' }), 'text/html': new Blob([c.html], { type: 'text/html' }) })]); return true; } catch { return false; }
}
async function writeImage(c) {
  try { const b = blobs.blob(c.blobId).then((x) => { if (!x) throw new Error('沒有這張圖'); return pngOf(x); }); await navigator.clipboard.write([new ClipboardItem({ 'image/png': b })]); return true; } catch { return false; }
}
export const touch = (id) => store.peek(id) && store.update(id, stamp(), { undo: false });
export async function copyClip(c, { quiet, plain = settings.peek('clip.plain', false) } = {}) {
  const ok = c.blobId ? await writeImage(c) : (c.html && !plain && await writeRich(c)) || await copyText(c.text);
  if (!ok) toast(c.blobId ? '這個瀏覽器不能複製圖片，長按圖片選「拷貝」' : '瀏覽器不讓複製，請自己選起來複製', { tone: 'warn' }); else if (!quiet) toast('複製好了', { icon: 'check' });
  if (ok) touch(c.id); return ok;
}
export const setPin = (ids, on) => store.tx(on ? '釘住' : '取消釘住', () => [].concat(ids).forEach((id) => store.update(id, { pinned: on })));

// ── 讀現在的剪貼簿 ──
const NOPE = '這個瀏覽器不讓網頁讀剪貼簿。在這一頁直接按貼上，一樣會留下來。';
/** 讀一次系統剪貼簿 → { text, html, image }。要在使用者按下去的當下呼叫 */
export async function readBoard() {
  const b = navigator.clipboard; if (!b?.read && !b?.readText) throw new Error(NOPE);
  try {
    if (b.read) { const out = { text: '', html: '', image: null }; for (const it of await b.read()) { const pic = it.types.find((t) => t.startsWith('image/')); if (pic && !out.image) out.image = await it.getType(pic); if (it.types.includes('text/plain')) out.text += await (await it.getType('text/plain')).text(); if (it.types.includes('text/html')) out.html += await (await it.getType('text/html')).text(); } return out; }
    return { text: await b.readText(), html: '', image: null };
  } catch (e) { throw new Error(e.name === 'NotAllowedError' ? '瀏覽器沒有允許讀剪貼簿。按網址列旁邊的圖示改成允許，或在這一頁直接按貼上。' : NOPE); }
}
/** 收進來並說清楚結果；像密碼的先不留，讓使用者自己決定 */
export async function take({ text, html, image }, from) {
  if (image) { const r = await keepImage(image, { from }); toast('圖片留下來了', { icon: 'check' }); return r.id; } const r = keep(text, { from, html });
  if (r.skipped) { toast({ empty: '剪貼簿是空的', long: '這段太長了，存成檔案比較合適', secret: `看起來像${r.why}，沒有留下來` }[r.skipped], { tone: r.skipped === 'empty' ? undefined : 'warn', action: r.skipped === 'secret' ? { label: '還是要留', run: () => { keep(text, { from, html, force: true }); toast('留下來了', { icon: 'check' }); } } : undefined }); return null; }
  toast(r.again ? '本來就有，移到最前面了' : '留下來了', { icon: 'check' }); return r.id;
}
export async function takeNow(from = '讀取剪貼簿') { try { return await take(await readBoard(), from); } catch (e) { toast(e.message, { tone: 'warn', ms: 7000 }); return null; } }
