// 檢查：哪些密碼重複用、太好猜、太久沒換。只在打開時算，不存結果。
import { strength } from './gen.mjs';
const DAY = 86400000;
export const passAt = (it) => it.passAt || it.createdAt;                            // 密碼什麼時候設的（改別的欄位不算）
export const passAge = (it, now) => Math.floor((now - Date.parse(passAt(it))) / DAY);

// oldDays：0＝不檢查。回傳 { total, bad, reused: [[項目…]…], weak: [項目], old: [項目] }，bad 是「有問題的有幾筆」，同一筆只算一次
export function checkup(items, { now = Date.now(), oldDays = 365 } = {}) {
  const list = items.filter((it) => it.type === 'login' && it.f.pass && !it.deletedAt), by = new Map();
  for (const it of list) by.set(it.f.pass, [...(by.get(it.f.pass) || []), it]);
  const reused = [...by.values()].filter((g) => g.length > 1).sort((a, b) => b.length - a.length), weak = list.filter((it) => strength(it.f.pass).level <= 1), old = oldDays ? list.filter((it) => passAge(it, now) >= oldDays).sort((a, b) => (passAt(a) < passAt(b) ? -1 : 1)) : [];
  return { total: list.length, reused, weak, old, bad: new Set([...reused.flat(), ...weak, ...old].map((it) => it.id)).size };
}
export const sharedWith = (it, items) => (it.f.pass ? items.filter((o) => o.id !== it.id && o.type === 'login' && !o.deletedAt && o.f.pass === it.f.pass) : []);
