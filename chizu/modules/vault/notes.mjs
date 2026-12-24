// 私密筆記：用密碼箱的鎖把一篇筆記加密。鎖著時筆記只剩代替的標題，搜尋、芝芝、匯出都看不到內容。
//   await hideNote(id)            鎖起來。沒打開密碼箱會先請使用者輸入主密碼；使用者取消就回 false
//   await openNote(note)          → { title, blocks, … }：只給畫面用，不要存回物件庫；使用者取消回 null
//   await saveNote(note, body)    把改過的內容加密存回去（body 同上，至少要有 title、blocks）
//   await showNote(id)            變回一般筆記
// 顯示內容的畫面要呼叫 hold()（回傳放開的函式），密碼箱才知道還有人在看；onLock(fn) 會在上鎖時通知，記得把內容收掉。
import { store } from '../../core/store.mjs';
import { db } from '../../core/db.mjs';
import * as safe from './safe.mjs';
import { rowToText, rowFromText } from './crypt.mjs';
export { hold, onLock } from './safe.mjs';

const PARTS = ['title', 'blocks', 'summary', 'cover', 'icon', 'props', 'text'];     // 會透露內容的欄位
export const isHidden = (note) => !!note?.sealed;
// 要用到鎖之前先確定是打開的；沒打開就跳出輸入主密碼的小視窗
export async function askOpen(reason = '') { await safe.boot(); if (safe.state.peek() === 'open') return true; return (await import('./gate.mjs')).askOpen(reason); }
const bodyOf = (note) => Object.fromEntries(PARTS.filter((k) => note[k] !== undefined).map((k) => [k, note[k]]));
const pack = async (id, body) => rowToText(await safe.sealFor('note', id, body));
// 舊版本是明文，要一起清掉
async function dropOld(id) { const list = await db.versionsOf(id); if (list.length) await db.delVersions(list.map((v) => v.key)); await (await import('../brain/page-snaps.mjs')).stripSnaps(id); }

export async function hideNote(id, { title = '私密筆記' } = {}) {
  const note = store.get(id); if (!note || isHidden(note)) return !!note; if (!(await askOpen('鎖住這篇筆記'))) return false;
  const body = bodyOf(note), empty = Object.fromEntries(PARTS.filter((k) => note[k] !== undefined).map((k) => [k, Array.isArray(note[k]) ? [] : k === 'props' ? {} : null]));
  await store.update(id, { ...empty, title, secret: true, sealed: await pack(id, body) }); await dropOld(id); return true;
}
export async function openNote(note) { if (!(await askOpen('打開這篇筆記'))) return null; return safe.unsealFor('note', note.id, rowFromText(note.sealed)); }
export async function saveNote(note, body) { await store.update(note.id, { sealed: await pack(note.id, body) }); await dropOld(note.id); }
export async function showNote(id) { const note = store.get(id), body = note && (await openNote(note)); if (!body) return false; await store.update(id, { ...body, secret: false, sealed: null }); return true; }
