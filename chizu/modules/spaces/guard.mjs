// 上鎖的空間：密碼、開著沒有、鎖著時哪些東西先不出現。
// 鎖是「遮起來」，不是加密：資料還在這台裝置上，同步和備份也照常。密碼只留雜湊，放這台裝置的資料庫，不寫進物件。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { db } from '../../core/db.mjs';

export const opened = signal(new Set());
export const isShut = (s) => !!s?.lock && !opened.value.has(s.id);
const PIN = 'space.pin', ROUNDS = 200000, TRIES = 5, WAIT = 30000;

// ---------- 哪些東西屬於鎖著的空間 ----------
const insideOf = (rootId) => { const all = store.all('folder'), out = new Set([rootId]); let more = true; while (more) { more = false; for (const f of all) if (!out.has(f.id) && out.has(f.parentId)) { out.add(f.id); more = true; } } return out; };
/** 放在這個空間的東西：標著這個空間的、在它的資料夾裡的、在它的專案裡的 */
export function belongs(s, inside = s.home?.folderId ? insideOf(s.home.folderId) : new Set()) {
  const project = s.home?.projectId || null;
  return (o) => !!o && o.kind !== 'space' && (o.spaceId === s.id || (o.folderId && inside.has(o.folderId)) || (o.kind === 'folder' && inside.has(o.id)) || (project && (o.projectId === project || o.id === project)));
}
/** 照現在的鎖重新算一次。鎖著的不出現在清單、搜尋、今日、最近改過 */
export function reveil() {
  const shut = store.all('space').filter((s) => s.lock && !opened.peek().has(s.id)); if (!shut.length) return store.veil(null);
  const tests = shut.map((s) => belongs(s)); store.veil((o) => tests.some((t) => t(o)));
}
export function open(id) { opened.value = new Set([...opened.peek(), id]); reveil(); }
export function shut(id) { if (!opened.peek().has(id)) return; opened.value = new Set([...opened.peek()].filter((x) => x !== id)); reveil(); }
export const shutAll = () => { if (opened.peek().size) { opened.value = new Set(); reveil(); } };

// ---------- 密碼 ----------
const hex = (b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
async function digest(code, salt) { const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(code), 'PBKDF2', false, ['deriveBits']); return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ROUNDS }, k, 256)); }
const pins = async () => (await db.kvGet(PIN)) || {}, savePin = async (id, p) => { const all = await pins(); if (p) all[id] = p; else delete all[id]; await db.kvSet(PIN, all); };
export const hasPin = async (id) => !!(await pins())[id];
const clean = (s) => String(s).toUpperCase().replace(/[^0-9A-Z]/g, '');
/** 設一組新的密碼，回傳忘記時用的備用碼（只會出現這一次） */
export async function setPin(id, code) {
  if (String(code).length < 4) throw new Error('密碼至少四個字。'); const salt = hex(crypto.getRandomValues(new Uint8Array(16))), letters = '23456789ABCDEFGHJKMNPQRSTVWXYZ', rescue = [...crypto.getRandomValues(new Uint8Array(12))].map((n) => letters[n % letters.length]).join('');
  await savePin(id, { salt, hash: await digest(String(code), salt), rescue: await digest(rescue, salt + 'r'), fails: 0, until: 0 }); return rescue.replace(/(.{4})(?=.)/g, '$1-');
}
export const dropPin = (id) => savePin(id, null);
/** 對了就打開。錯太多次要等一下 */
export async function checkPin(id, code, { rescue = false } = {}) {
  const p = (await pins())[id]; if (!p) throw new Error('這台裝置還沒有設定密碼。'); const left = Math.ceil((p.until - Date.now()) / 1000); if (left > 0) throw new Error(`試太多次了，等 ${left} 秒再試。`);
  const ok = rescue ? (await digest(clean(code), p.salt + 'r')) === p.rescue : (await digest(String(code), p.salt)) === p.hash;
  if (ok) { if (p.fails) await savePin(id, { ...p, fails: 0, until: 0 }); return true; }
  const fails = p.fails + 1; await savePin(id, { ...p, fails, until: fails % TRIES ? 0 : Date.now() + WAIT }); return false;
}
export const lockAfter = () => settings.get('space.lockAfter', 5);
