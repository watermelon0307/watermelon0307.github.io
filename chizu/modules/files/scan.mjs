// 掃描重複與相似。算過的記著，第二次打開是馬上有結果。
import { blobs } from '../../core/blobs.mjs';
import { aboutOf, setAbout, finesOf, keepFine, textOf, loadTexts, paperOf, keepPaper } from './about.mjs';
import { hashBlob, lookAt, sameGroups, likePairs, groupPairs, distance, LOOK } from './hash.mjs';
import { signAt, fineLike, otherNumbers, needsPaper, samePaper } from './fine.mjs';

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
  for (const r of list) { stopped(signal); step(n++, list.length, r.name); const a = aboutOf(r.id); if (a.look !== undefined && a.ver === LOOK) continue; const b = await blobs.blob(r.id), l = b && await lookAt(b); setAbout(r.id, { ...(l || { look: '' }), ver: LOOK }); if (n % 4 === 0) await breath(); }
  return list.map((r) => ({ ...r, ...aboutOf(r.id), id: r.id, size: r.size })).filter((r) => r.look);
}
/** 粗看像的才細看；算過的存起來，下次直接用 → Map（id → 細看用的資料） */
async function signAll(rows, done, { signal, step = () => {} } = {}) {
  const out = new Map(), had = await finesOf(rows.map((r) => r.id)); let n = 0;
  for (const [i, r] of rows.entries()) { stopped(signal); step(done + n++, done + rows.length, r.name); if (had[i]?.wave) { out.set(r.id, had[i]); continue; } const b = await blobs.blob(r.id), s = (b && await signAt(b)) || { wave: null }; out.set(r.id, s); if (s.wave) keepFine(r.id, s); await breath(); }
  return out;
}
const near = (signs, loose) => (a, b) => fineLike(signs.get(a.id), signs.get(b.id), { loose }) && !otherNumbers(textOf(a.id), textOf(b.id));
/** 兩張用大圖比。比過的記著（檔案的內容不會變），下次不用再把兩張大圖解開；me 是 a 的原檔，已經拿在手上就給。
 * 這一次圖解不開（samePaper 回 null）先當成不同，但不記：下次掃描要重新比，不能因為一時解不開就永遠認定不是同一張 */
async function paired(a, b, me) {
  const had = await paperOf(a.id, b.id); if (had !== undefined) return had;
  const same = await samePaper(me || await blobs.blob(a.id), await blobs.blob(b.id)); if (same !== null) keepPaper(a.id, b.id, same); await breath(); return !!same;
}
/** 白紙黑字的再用大圖確認一次。每一組拿第一張和其他的比，對不上的那些自己再湊一次 */
async function sure(groups, signs, signal) {
  const out = []; for (const g of groups) {
    if (!g.every((r) => needsPaper(signs.get(r.id)))) { out.push(g); continue; }
    for (let left = g; left.length > 1;) { const [hub, ...rest] = left, yes = [hub], no = []; for (const r of rest) { stopped(signal); (await paired(hub, r) ? yes : no).push(r); } if (yes.length > 1) out.push(yes); left = no; }
  } return out;
}
/** 很像的圖；完全一樣的已經另外列了，這裡只留一張代表。limit 大一點是「寬鬆」 */
export async function scanLike(rows, { limit = 12, ...o } = {}) {
  await loadTexts(); const all = await lookAll(rows, o), seen = new Set(), list = all.filter((r) => { const h = aboutOf(r.id).hash; if (!h) return true; if (seen.has(h)) return false; seen.add(h); return true; }), pairs = likePairs(list, limit);
  const need = [...new Set(pairs.flat())].map((i) => list[i]), signs = await signAll(need, all.length, o), loose = limit > 14, alike = near(signs, loose), ok = []; let n = 0;
  for (const p of pairs) { if (alike(list[p[0]], list[p[1]])) ok.push(p); if (++n % 60 === 0) { stopped(o.signal); await breath(); } } return sure(groupPairs(list, ok), signs, o.signal);
}
/** 和這一張最像的，最像的在前 → [{ …row, gap }] */
export async function likeThis(row, rows, o = {}) {
  await loadTexts(); const all = await lookAll(rows, o), me = all.find((r) => r.id === row.id); if (!me) return []; const some = all.filter((r) => r.id !== me.id).map((r) => ({ ...r, gap: distance(r.look, me.look) })).filter((r) => r.gap <= 30).sort((a, b) => a.gap - b.gap).slice(0, 200);
  const signs = await signAll([me, ...some], all.length, o), alike = near(signs, true), paper = needsPaper(signs.get(me.id)) && await blobs.blob(me.id), out = [];
  for (const r of some.filter((x) => alike(me, x)).slice(0, 60)) { stopped(o.signal); if (!paper || !needsPaper(signs.get(r.id)) || await paired(me, r, paper)) out.push(r); } return out;
}
