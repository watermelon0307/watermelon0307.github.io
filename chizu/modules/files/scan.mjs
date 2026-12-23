// 掃描重複與相似。算過的記著，第二次打開是馬上有結果。
import { blobs } from '../../core/blobs.mjs';
import { aboutOf, setAbout } from './about.mjs';
import { hashBlob, lookAt, sameGroups, likeGroups, distance } from './hash.mjs';

const breath = () => new Promise((ok) => setTimeout(ok)), stopped = (s) => { if (s?.aborted) throw Object.assign(new Error('已停止'), { name: 'AbortError' }); };
const big = (g) => -(g.length - 1) * g[0].size;
/** 大小不一樣的不可能相同，所以只讀大小撞在一起的 → [[row…]…]，省最多的在前 */
export async function scanSame(rows, { signal, step = () => {} } = {}) {
  const by = new Map(); for (const r of rows) if (r.size) (by.get(r.size) || by.set(r.size, []).get(r.size)).push(r);
  const todo = [...by.values()].filter((l) => l.length > 1).flat(); let n = 0;
  for (const r of todo) { stopped(signal); step(n++, todo.length, r.name); if (aboutOf(r.id).hash) continue; const b = await blobs.blob(r.id); if (b) setAbout(r.id, { hash: await hashBlob(b, { signal }) }); }
  return sameGroups(todo.map((r) => ({ ...r, hash: aboutOf(r.id).hash }))).sort((a, b) => big(a) - big(b));
}
const canLook = (r) => r.type === 'image' && !/^(svg|heic|heif|tiff?|ico)$/.test(r.ext) && r.size < 80e6;
/** 每張圖看一眼，記下長相 → 有長相的圖 */
export async function lookAll(rows, { signal, step = () => {} } = {}) {
  const list = rows.filter(canLook); let n = 0;
  for (const r of list) { stopped(signal); step(n++, list.length, r.name); const a = aboutOf(r.id); if (a.look !== undefined) continue; const b = await blobs.blob(r.id), l = b && await lookAt(b); setAbout(r.id, l || { look: '' }); if (n % 4 === 0) await breath(); }
  return list.map((r) => ({ ...r, ...aboutOf(r.id), id: r.id, size: r.size })).filter((r) => r.look);
}
/** 很像的圖；完全一樣的已經另外列了，這裡只留一張代表 */
export async function scanLike(rows, { limit = 12, ...o } = {}) { const all = await lookAll(rows, o), seen = new Set(); return likeGroups(all.filter((r) => { const h = aboutOf(r.id).hash; if (!h) return true; if (seen.has(h)) return false; seen.add(h); return true; }), limit); }
/** 和這一張最像的，最像的在前 → [{ …row, gap }] */
export async function likeThis(row, rows, o) { const all = await lookAll(rows, o), me = all.find((r) => r.id === row.id); return me ? all.filter((r) => r.id !== me.id && !!r.flat === !!me.flat).map((r) => ({ ...r, gap: distance(r.look, me.look) })).filter((r) => r.gap <= 30).sort((a, b) => a.gap - b.gap).slice(0, 60) : []; }
