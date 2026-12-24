// 合併：多的那幾份併進留下來的那一個。
// 內容一模一樣的：用到的地方全部換過去，看起來不會有任何不同。
// 只是「很像」的其實是另一張圖：沒人用的才收進垃圾桶；有人用的要先讓使用者看過哪一筆會換成哪張圖；收據、證件、病歷、合約這類紀錄，一律留著原檔。
import { store } from '../../core/store.mjs';
import { snapshot } from '../../core/versions.mjs';
import { blobs } from '../../core/blobs.mjs';
import { aboutOf, setAbout } from './about.mjs';
import { hashBlob } from './hash.mjs';
import { rowOf, objOf, repoint, swapDeep, swapper, topChanges } from './data.mjs';

// 圖只是配圖的內容，換成很像的另一張還說得過去。沒列在這裡的（收據、收支、健康、掃描、信件、資料庫的欄位、創作紀錄…）都當成紀錄
const PICTURE = new Set('note canvas sticky wall memo journal jbook board slides project folder space site deck card story shots motion chapter manuscript photoalbum countdown anniversary memory dashboard idea template notetpl jtemplate'.split(' '));
export const isRecord = (o) => !PICTURE.has(o.kind);
const once = (l) => [...new Set(l)], union = (...l) => once(l.flat().filter(Boolean));

/** 內容真的一樣的 → Set（id）。大小不同就不可能一樣，不用讀 */
async function twinsOf(k, list) {
  const hashOf = async (r) => { const h = aboutOf(r.id).hash; if (h) return h; const b = await blobs.blob(r.id); if (!b) return ''; const v = await hashBlob(b); setAbout(r.id, { hash: v }); return v; }, out = new Set();
  for (const r of list) if (r.size === k.size) { const h = await hashOf(k); if (h && h === await hashOf(r)) out.add(r.id); } return out;
}
// 對話裡芝芝做過的步驟只是提到檔案，不算在用（附在訊息裡的圖才算）
const textOf = (o) => JSON.stringify(o, o.kind === 'chat' ? (_, v) => (v?.t === 'step' ? null : v) : undefined);
/** 哪些內容用到這些檔案。相簿、連結記的是 media 編號，也算在用；剪貼簿會自己清掉，不算 → Map（檔案 id → [物件]） */
function usersOf(list) {
  const own = new Map(list.flatMap((r) => [[r.id, r.id], ...(r.obj ? [[r.obj.id, r.id]] : [])])), out = new Map(list.map((r) => [r.id, []]));
  for (const o of store.everything()) { if (own.has(o.id) || o.kind === 'clip') continue; const hit = new Set([...textOf(o).matchAll(/(?:blob|media)_[0-9A-Z]{26}/g)].map(([id]) => own.get(id)).filter(Boolean)); hit.forEach((id) => out.get(id).push(o)); } return out;
}
/** 併之前先看會動到什麼 → { keep, same 一模一樣的, loose 很像而且沒人用, swaps:[{ r, o }] 哪一筆會換成留下的那張, held:[{ r, by }] 紀錄的原檔，不動 } */
export async function mergePlan(keep, drops) {
  const k = rowOf(keep), list = drops.map(rowOf).filter((r) => r && r.id !== k?.id); if (!k || !list.length) return null;
  const twins = await twinsOf(k, list), like = list.filter((r) => !twins.has(r.id)), users = usersOf(like), out = { keep: k, same: list.filter((r) => twins.has(r.id)), loose: [], swaps: [], held: [] };
  for (const r of like) { const by = users.get(r.id), held = by.filter(isRecord); if (held.length) out.held.push({ r, by: held }); else if (by.length) by.forEach((o) => out.swaps.push({ r, o })); else out.loose.push(r); } return out;
}
/**
 * 把 drops 併進 keep：標籤、資料夾、備註合起來，多的那幾份進垃圾桶。整件事是一步可以復原的操作。
 * swap 為真才會換掉「很像、但有人在用」的（先給使用者看過 mergePlan 的 swaps）→ { count: 改了幾個地方, step, undo, bin 進垃圾桶的 media, gone 併掉的檔案, size, held }
 */
export async function mergeInto(keep, drops, { swap = false } = {}) {
  const p = await mergePlan(keep, drops); if (!p) return null; const moved = swap ? once(p.swaps.map((x) => x.r)) : [], gone = [...p.same, ...p.loose, ...moved]; if (!gone.length) return { count: 0, step: null, undo: () => {}, bin: [], gone: [], size: 0, held: p.held };
  const pairs = new Map(p.same.map((r) => [r.id, p.keep.id])), skip = new Set(), swaps = p.swaps.filter((x) => moved.includes(x.r)); let bin = [], to = null, more = 0; for (const id of once(swaps.map((x) => x.o.id))) await snapshot(id, '換圖之前');
  const before = () => {
    to = objOf(p.keep.id); const o = store.peek(to), own = gone.map((r) => r.obj).filter(Boolean), first = (k) => o[k] || own.find((x) => x[k])?.[k] || null; bin = gone.map((r) => objOf(r.id)); [to, ...bin].forEach((i) => skip.add(i)); p.same.forEach((r) => r.obj && pairs.set(r.obj.id, to));
    store.update(to, { tags: union(o.tags, ...own.map((x) => x.tags)), folders: union(o.folders, ...own.map((x) => x.folders)), note: union(o.note, ...own.map((x) => x.note)).join('\n'), pinned: !!o.pinned || own.some((x) => x.pinned), mark: first('mark'), fileUse: first('fileUse'), fileState: first('fileState'), scene: first('scene') });
  }, after = () => {
    const fn = swapper(new Map(moved.flatMap((r) => [[r.id, p.keep.id], ...(r.obj ? [[r.obj.id, to]] : [])])));
    for (const id of once(swaps.map((x) => x.o.id))) { const o = store.peek(id), next = topChanges(o, swapDeep(o, fn)); delete next.id; if (Object.keys(next).length) { store.update(id, next, { keepTime: true }); more++; } } store.remove(bin);
  };
  const r = await repoint(pairs, gone.length > 1 ? `合併 ${gone.length + 1} 個檔案` : `合併「${p.keep.name}」`, { skip, before, after }); return { ...r, count: r.count + more, bin, gone: gone.map((x) => x.id), size: gone.reduce((n, x) => n + x.size, 0), held: p.held };
}
