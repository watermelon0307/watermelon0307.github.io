// 檔案工具真正做的事。給芝芝用時，私人的內容（健康、證件、鎖起來的）不列出來。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { warmFind } from '../../core/find.mjs';
import { dateOf, addDays, today } from '../../core/time.mjs';
import { load, allRows, filterRows, rowOf, boxes, inBox, newBox, putIn, addTags, rename, objOf, leftovers, addFiles, fileOf, forTidy } from './data.mjs';
import { loadTexts } from './about.mjs';
import { typeInfo, sizeText, splitName } from './types.mjs';
import { plan, newRule } from './rename.mjs';

const fail = (m) => { throw new Error(m); }, mine = (ctx) => !ctx?.source || ctx.source === 'user', short = (r) => ({ id: r.id, 檔名: r.name, 種類: typeInfo(r.type).name, 大小: sizeText(r.size), 加入: r.at?.slice(0, 10), 用在: r.owners.slice(0, 3).map((o) => titleOf(store.peek(o.id))).filter(Boolean), 標籤: r.tags.length ? r.tags : undefined });
// 只被私人內容用到的檔案，芝芝看不到；使用者自己放進檔案櫃的照一般內容處理
const seen = (r, ctx) => mine(ctx) || ((!r.obj || canShareWithAI(r.obj)) && r.owners.every((o) => canShareWithAI(store.peek(o.id))));
const list = async (ctx) => { await Promise.all([load(), warmFind(), loadTexts()]); return allRows().filter((r) => seen(r, ctx)); };
const boxBy = (name) => boxes().find((b) => b.id === name || b.title === String(name).trim());
function choose(rows, { files, query, type, folder }) {
  if (files?.length) return files.map((f) => rows.find((r) => r.id === f || r.obj?.id === f) || rows.find((r) => r.name === f) || rows.find((r) => r.base === f) || fail(`找不到「${f}」這個檔案`)); if (!query && !type && !folder) fail('要說是哪幾個檔案：檔名、種類或資料夾');
  let l = rows; if (folder) { const b = boxBy(folder); if (!b) fail(`沒有「${folder}」這個資料夾`); l = inBox(b, rows); } l = filterRows(l, { q: query || '', type: type || '', sort: 'old' }); return l.length ? l : fail('沒有符合的檔案');
}
export async function find_files({ query = '', type = '', tag, folder, days, limit = 30 }, ctx) {
  let l = filterRows(await list(ctx), { q: query, type }); if (tag) l = l.filter((r) => r.tags.includes(tag)); if (folder) { const b = boxBy(folder); l = b ? inBox(b, l) : fail(`沒有「${folder}」這個資料夾`); } if (days !== undefined) { const from = addDays(today(), -days); l = l.filter((r) => r.at && dateOf(r.at) >= from); }
  const some = l.slice(0, limit); return { message: l.length ? `找到 ${l.length} 個${l.length > some.length ? `，先列 ${some.length} 個` : ''}` : '沒有符合的檔案', data: some.map(short), ids: some.map((r) => r.obj?.id).filter(Boolean), open: some.length === 1 ? '#/files/all?f=' + some[0].id : undefined };
}
function names(rows, { pattern, find, replace = '', names: given }) {
  if (given?.length) { if (given.length !== rows.length) fail(`有 ${rows.length} 個檔案，但給了 ${given.length} 個名字`); return plan(rows.map((r, i) => ({ ...r, name: r.ext && splitName(given[i])[1].toLowerCase() !== r.ext ? `${given[i]}.${r.ext}` : given[i] })), []).map((x, i) => ({ ...x, id: rows[i].id, from: rows[i].name, changed: x.to !== rows[i].name })); }
  if (find) return plan(rows, [{ ...newRule('replace'), find, to: replace }]); if (!pattern) fail('要說新名字的樣子，或要換掉哪些字');
  const w = String(rows.length).length < 2 ? 2 : String(rows.length).length, day = (iso) => (iso || '').slice(0, 10), made = rows.map((r, i) => pattern.replace(/\{原名\}/g, r.base).replace(/\{編號\}/g, String(i + 1).padStart(w, '0')).replace(/\{日期\}/g, day(r.at)).replace(/\{拍攝日期\}/g, day(r.taken || r.at)));
  return plan(rows.map((r, i) => ({ ...r, name: r.ext ? `${splitName(made[i])[1].toLowerCase() === r.ext ? splitName(made[i])[0] : made[i]}.${r.ext}` : made[i] })), []).map((x, i) => ({ ...x, from: rows[i].name, changed: x.to !== rows[i].name }));
}
export async function rename_files(args, ctx) { const l = names(choose(await list(ctx), args), args).filter((x) => x.changed && !x.problem); if (!l.length) fail('名字都一樣，沒有要改的'); rename(l.map((x) => ({ id: x.id, to: x.to }))); return { message: `改好 ${l.length} 個檔名`, data: l.slice(0, 40).map((x) => `${x.from} → ${x.to}`), ids: l.map((x) => rowOf(x.id)?.obj?.id).filter(Boolean) }; }
export async function tag_files(args, ctx) { if (!args.add?.length && !args.remove?.length) fail('要說加哪些標籤'); const l = choose(await list(ctx), args), ids = addTags(l.map((r) => r.id), args.add || [], args.remove || []); return { message: `${l.length} 個檔案的標籤改好了`, ids }; }
async function proposal(args, ctx) {
  const rows = await list(ctx), { suggest } = await import('./tidy-rules.mjs'); if (args.plan?.length) return args.plan.map((p) => ({ r: choose(rows, { files: [p.file] })[0], folder: p.folder.trim(), why: p.why || '' })).filter((x) => x.folder);
  const l = args.files?.length || args.query || args.type || args.folder ? choose(rows, args) : rows.filter((r) => !r.boxes.length); return suggest(l.map(forTidy), { rows, boxes: boxes() }).map((x) => ({ r: rowOf(x.id), folder: x.folder, why: x.why }));
}
/** 真的放進去：同名的資料夾沿用，沒有的才建 */
export function applyTidy(items, label) { return store.tx(label || `整理 ${items.length} 個檔案`, () => { const at = new Map(boxes().filter((b) => !b.rule).map((b) => [b.title, b.id])); for (const { id, folder } of items) { if (!at.has(folder)) at.set(folder, newBox(folder).id); putIn([id], at.get(folder)); } return at.size; }); }
export async function organize_files(args, ctx) { const l = await proposal(args, ctx); if (!l.length) return { message: '沒有需要整理的檔案，都放好了。' }; applyTidy(l.map((x) => ({ id: x.r.id, folder: x.folder }))); return { message: `${l.length} 個檔案放進 ${new Set(l.map((x) => x.folder)).size} 個資料夾`, data: l.slice(0, 60).map((x) => `${x.r.name} → ${x.folder}`), open: '#/files', ids: l.map((x) => rowOf(x.r.id)?.obj?.id).filter(Boolean) }; }
export async function find_duplicates({ similar }, ctx) {
  const rows = await list(ctx), { scanSame, scanLike } = await import('./scan.mjs'), same = await scanSame(rows), like = similar ? await scanLike(rows) : [], save = same.reduce((n, g) => n + g.slice(1).reduce((s, r) => s + r.size, 0), 0);
  return { message: same.length || like.length ? [same.length && `${same.length} 組完全一樣，可以省 ${sizeText(save)}`, like.length && `${like.length} 組很像的圖`].filter(Boolean).join('，') : '沒有重複的檔案', data: { 一樣: same.slice(0, 20).map((g) => g.map((r) => r.name)), 很像: like.slice(0, 20).map((g) => g.map((r) => r.name)) }, open: '#/files/same' };
}
export async function files_space(_, ctx) {
  const rows = await list(ctx), by = new Map(); for (const r of rows) by.set(r.type, (by.get(r.type) || 0) + r.size); const total = rows.reduce((n, r) => n + r.size, 0), l = [...by].sort((a, b) => b[1] - a[1]), big = [...rows].sort((a, b) => b.size - a.size).slice(0, 5), left = (await leftovers()).rows, free = left.reduce((n, r) => n + r.size, 0);
  return { message: rows.length ? `${rows.length} 個檔案，共 ${sizeText(total)}。${l.slice(0, 3).map(([t, n]) => `${typeInfo(t).name} ${sizeText(n)}`).join('、')}。最大的是「${big[0].name}」（${sizeText(big[0].size)}）${left.length ? `。有 ${left.length} 個沒人在用，共 ${sizeText(free)}` : ''}` : '檔案櫃是空的', data: { 各類: Object.fromEntries(l.map(([t, n]) => [typeInfo(t).name, sizeText(n)])), 最大的: big.map(short) }, open: '#/files/space' };
}
export async function zip_files(args, ctx) {
  const l = choose(await list(ctx), args), { packZip } = await import('./zipread.mjs'), files = []; for (const r of l) files.push({ name: r.name, at: r.taken || r.at, blob: await fileOf(r) }); const z = await packZip(files), name = (args.name || '檔案').replace(/\.zip$/i, '') + '.zip', got = await addFiles([new File([z], name, { type: 'application/zip' })]), id = got.ids[0] || got.same[0];
  return { message: `${l.length} 個檔案收成「${name}」，${sizeText(z.size)}`, ids: [objOf(id)], open: '#/files/all?f=' + id, undo: got.undo ? () => store.undoStep(got.undo) : undefined };
}
export const previews = {
  rename_files: async (a, ctx) => names(choose(await list(ctx), a), a).filter((x) => x.changed).map((x) => ({ title: x.problem === 'empty' ? '名字會變成空的，不改' : '檔名', before: x.from, after: x.to })),
  tag_files: async (a, ctx) => choose(await list(ctx), a).map((r) => ({ title: r.name, before: r.tags.join('、') || '沒有標籤', after: [...new Set([...r.tags, ...(a.add || [])])].filter((t) => !a.remove?.includes(t)).join('、') || '沒有標籤' })),
  organize_files: async (a, ctx) => (await proposal(a, ctx)).map((x) => ({ title: x.r.name, before: '還沒分類', after: `${x.folder}${x.why ? `（${x.why}）` : ''}` }))
};
