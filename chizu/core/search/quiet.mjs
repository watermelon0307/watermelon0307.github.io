// 閒著的時候慢慢看：圖片的主色、圖片裡的字、附件的內文。看過就記在這台裝置，下次搜尋得到。
// 一次一件；正在操作、切到別的分頁就先停。圖片裡的字要先有辨識用的語言資料，沒有就不做（不偷偷下載）。
import { signal } from '../lib.mjs';
import { blobs } from '../blobs.mjs';
import { settings } from '../settings.mjs';
import { store } from '../store.mjs';
import { aboutOf, keepText, loadAbout, loadTexts, readAll, setAbout } from '../../modules/files/about.mjs';
import { allRows, load } from '../../modules/files/data.mjs';
import { touchSearch } from '../search.mjs';
import { forget } from './facts.mjs';

export const quietSig = signal(null);                                            // { what:'tint'|'words', done, total }
export const wants = (k) => settings.peek('find.' + k, true);
const CALM = 1500, BIGGEST = 30e6; let last = 0, running = false, again = 0, listening = false;
const calm = async () => { do { await new Promise((r) => (globalThis.requestIdleCallback ? requestIdleCallback(r, { timeout: 2000 }) : setTimeout(r, 400))); if (document.hidden || Date.now() - last < CALM) await new Promise((r) => setTimeout(r, 700)); } while (document.hidden || Date.now() - last < CALM); };
// 檔案本身的那一筆在 obj，提到它的在 owners，兩邊都算
const holders = (r) => [r.obj, ...r.owners].filter(Boolean).map((o) => store.peek(o.id)).filter(Boolean);
const changed = (r) => { const ids = holders(r).map((o) => o.id); ids.forEach((id) => forget(store.peek(id))); touchSearch(ids); };
const pictures = () => allRows().filter((r) => r.type === 'image' && r.size < BIGGEST && holders(r).some((o) => !o.secret && !o.deletedAt));
export const toTint = () => pictures().filter((r) => !aboutOf(r.id).tint), toRead = () => pictures().filter((r) => aboutOf(r.id).read === undefined && !r.obj?.ocr && !/svg/.test(r.mime || r.ext || ''));

export async function startQuiet() {
  if (!listening) { listening = true; for (const t of ['pointerdown', 'keydown', 'wheel', 'touchmove']) addEventListener(t, () => { last = Date.now(); }, { passive: true, capture: true }); store.on((e) => { if ((e.changes || []).some((c) => (c.after || c.next || store.peek(c.id))?.kind === 'media')) later(); }); }
  if (running) return; running = true;
  try { await Promise.all([loadAbout(), loadTexts()]); await load(); if (wants('files')) readAll(allRows()); if (wants('tint')) await each('tint', toTint, tint); if (wants('ocr') && await canReadHere()) await each('words', toRead, read); }
  catch (e) { console.warn('[搜尋] 背景整理停下來了', e); } finally { running = false; quietSig.value = null; }
}
const later = () => { clearTimeout(again); again = setTimeout(startQuiet, 12000); };
export async function canReadHere() { try { const m = await import('../../ocr/index.mjs'); return !!(await m.langsReady())?.length; } catch { return false; } }
async function each(what, list, fn) {
  let done = 0; for (;;) { const todo = list(), r = todo[0]; if (!r || !wants(what === 'words' ? 'ocr' : what)) return; quietSig.value = { what, done, total: done + todo.length }; await calm(); await fn(r); done++; }
}
async function tint(r) {
  let list = []; try { const b = await blobs.blob(r.id); if (b) list = (await (await import('../color.mjs')).colorsOf(b, 6)).map((c) => [c.hex, Math.round(c.share * 100)]); } catch { /* 打不開的圖就記成沒有，不要每次重試 */ }
  setAbout(r.id, { tint: list }); changed(r);
}
async function read(r) {
  let text = ''; try { const b = await blobs.blob(r.id); if (b) text = (await (await import('../../ocr/index.mjs')).readText(b, { mode: 'local' }))?.text || ''; } catch { /* 同上 */ }
  keepText(r.id, text.trim()); changed(r);
}
