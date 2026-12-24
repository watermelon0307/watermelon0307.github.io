// 舊的次元小窩（os/Anima.html）留在這台裝置的資料：谷子、推角、坑位、和同好一起的坑裡寫到的作品。只讀，不改也不刪。
import { keysOf } from './key.mjs';

function open() {
  return new Promise((ok) => {
    if (!('indexedDB' in window)) { ok(null); return; } let rq; try { rq = indexedDB.open('anima'); } catch { ok(null); return; }
    rq.onupgradeneeded = () => { try { rq.transaction.abort(); } catch { /* 已經停了 */ } };   // 沒有用過舊版：不要替它建一個空的
    rq.onsuccess = () => ok(rq.result); rq.onerror = (e) => { e.preventDefault?.(); ok(null); }; rq.onblocked = () => ok(null);
  });
}
const read = (db, key) => new Promise((ok) => { try { const q = db.transaction('kv', 'readonly').objectStore('kv').get(key); q.onsuccess = () => ok(q.result); q.onerror = () => ok(null); } catch { ok(null); } });
const split = (s) => String(s || '').split(/[、，,／/；;\n]+/).map((x) => x.replace(/^[《「『【\s]+|[》」』】\s]+$/g, '').trim()).filter((x) => x && x.length <= 80);

/** 找得到的作品，排成跟辨識結果一樣的格式；沒有就空陣列 */
export async function oldWorks() {
  const db = await open(); if (!db) return []; let got;
  try { got = await Promise.all(['profile', 'items', 'friends'].map((k) => read(db, k))); } finally { db.close(); }
  const [profile, items, friends] = got, map = new Map();
  const put = (title, from, more = {}, sure = 0.9) => { const keys = keysOf({ title }); if (!keys.length) return; let r = keys.map((k) => map.get(k)).find(Boolean); if (!r) { r = { title, alt: '', kind: '', state: '', tags: [], roles: [], sure, why: [], raw: from }; if (sure < 0.6) r.why.push('name'); for (const k of keys) map.set(k, r); } r.sure = Math.max(r.sure, sure); if (r.sure >= 0.6) r.why = []; if (more.role && !r.roles.some((x) => x.name === more.role) && r.roles.length < 12) r.roles.push({ name: more.role.slice(0, 24) }); };
  for (const o of Array.isArray(profile?.oshi) ? profile.oshi : []) for (const t of split(o?.work)) put(t, '推し ' + (o.name || ''), { role: String(o.name || '').trim() });
  for (const x of Array.isArray(items) ? items : []) for (const t of split(x?.work)) put(t, '谷子 ' + (x.name || ''));
  for (const x of Array.isArray(friends) ? friends : []) if (!x?.npc) for (const t of split(x?.works)) put(t, '和同好一起的坑');
  for (const t of Array.isArray(profile?.tags) ? profile.tags : []) for (const y of split(t)) put(y, '坑位', {}, 0.5);   // 坑位有人寫作品，也有人寫類型：標成不確定
  return [...new Set(map.values())];
}
