// 一則筆記的鎖：內容用你設的密碼加密，標題留著當門牌。鎖著時搜尋、芝芝、匯出都拿不到內容。
// 打開後金鑰只放在記憶體：按「鎖起來」、關掉分頁、放著十分鐘就收掉。密碼不會存在任何地方，忘了就救不回來。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import { excerptOf } from './data.mjs';

const crypt = () => import('../vault/crypt.mjs'), vault = () => import('../vault/notes.mjs');
const PARTS = ['blocks', 'markdown', 'cover', 'attachments', 'customProperties', 'review', 'comments', 'sources'];
const IDLE = 10 * 60 * 1000;
const open = new Map(), sig = signal(0), changed = () => { sig.value++; };
// 密碼箱那邊鎖的筆記存成陣列，這裡鎖的是一段文字
const isVault = (n) => Array.isArray(n?.sealed);

/** 打開中的內容；還鎖著回 null。畫面用它就會跟著開關更新 */
export const openBody = (id) => { sig.value; return open.get(id)?.body || null; };
export const isOpenNow = (id) => open.has(id);

const bodyOf = (n) => Object.fromEntries(PARTS.filter((k) => n[k] !== undefined).map((k) => [k, n[k]]));
async function dropOld(id) { const list = await db.versionsOf(id); if (list.length) await db.delVersions(list.map((v) => v.key)); await (await import('../brain/page-snaps.mjs')).stripSnaps(id); }
const rest = (id) => { const o = open.get(id); if (!o) return; clearTimeout(o.timer); o.timer = setTimeout(() => closeNote(id), IDLE); };

/** 上鎖。鎖起來之前的版本是明文，一起清掉 */
export async function lockNote(id, password) {
  const note = store.peek(id);
  if (!note || note.sealed) return;
  const { sealWith } = await crypt(), body = bodyOf(note), sealed = await sealWith(password, body);
  store.update(id, { sealed, secret: true, locked: true, blocks: [], excerpt: '', markdown: null, cover: null, attachments: [], customProperties: {}, review: null, comments: null, sources: null }, { undo: false });
  await dropOld(id);
}
/** 用密碼打開。密碼不對會丟白話錯誤 */
export async function unlock(id, password) {
  const note = store.peek(id), c = await crypt();
  if (isVault(note)) { const body = await (await vault()).openNote(note); if (!body) return null; open.set(id, { vault: true, body }); changed(); rest(id); return body; }
  const p = JSON.parse(note.sealed);
  let key;
  try { key = await c.openVault(c.headFromText({ v: 1, id: 'solo', pass: p.pass, code: null }), { password }); } catch { throw new Error('密碼不對，再試一次。'); }
  const body = await c.unseal(key, 'solo', 'solo', c.rowFromText(p.row));
  open.set(id, { key, pass: p.pass, body }); changed(); rest(id);
  return body;
}
/** 打開著的時候改東西：內容先更新畫面、再把加密過的存起來；標題、標籤這些門牌上的字照常存 */
export function writeOpen(id, patch, info) {
  const o = open.get(id);
  if (!o) return;
  const inside = {}, outside = {};
  for (const [k, v] of Object.entries(patch)) (PARTS.includes(k) ? inside : outside)[k] = v;
  delete outside.excerpt;
  if (Object.keys(outside).length) store.update(id, outside, info);
  if (!Object.keys(inside).length) return;
  o.body = { ...o.body, ...inside }; changed(); rest(id);
  clearTimeout(o.save); o.dirty = true;
  o.save = setTimeout(() => flush(id), 500);
}
export async function flush(id) {
  const o = open.get(id), note = store.peek(id);
  if (!o?.dirty || !note) return;
  clearTimeout(o.save); o.dirty = false;
  if (o.vault) return (await vault()).saveNote(note, o.body);
  const c = await crypt(), row = c.rowToText(await c.seal(o.key, 'solo', 'solo', o.body));
  store.update(id, { sealed: JSON.stringify({ format: 'chizu-sealed', v: 1, pass: o.pass, row }) }, { undo: false });
}
export async function closeNote(id) {
  await flush(id);
  const o = open.get(id);
  if (!o) return;
  clearTimeout(o.timer); open.delete(id); changed();
}
/** 拿掉鎖，變回一般的筆記。要先打開 */
export async function removeLock(id) {
  const o = open.get(id);
  if (!o) return;
  await flush(id);
  store.update(id, { ...o.body, excerpt: excerptOf(o.body.blocks), sealed: null, secret: false, locked: false }, { undo: false });
  await closeNote(id);
}
if (typeof addEventListener === 'function') addEventListener('pagehide', () => { for (const id of open.keys()) flush(id); });
