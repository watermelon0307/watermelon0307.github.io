// 檔案工具真正做的事。給芝芝用時，私人的內容（健康、證件、鎖起來的）不列出來。
import { store } from '../../core/store.mjs';
import { titleOf, canShareWithAI } from '../../core/registry.mjs';
import { warmFind } from '../../core/find.mjs';
import { dateOf, addDays, today } from '../../core/time.mjs';
import { load, allRows, filterRows, rowOf, boxes, inBox, newBox, putIn, addTags, setLabel, rename, objOf, leftovers, addFiles, fileOf, forTidy, latestOf, withJob, job } from './data.mjs';
import { loadTexts } from './about.mjs';
import { typeInfo, sizeText, splitName, isShot } from './types.mjs';
import { LABELS, labelNamed, optionsOf } from './labels.mjs';
import { blind, cost, describe, mayShow, MOST, viewer } from './see.mjs';
import { plan, newRule } from './rename.mjs';

const fail = (m) => { throw new Error(m); }, mine = (ctx) => !ctx?.source || ctx.source === 'user', short = (r) => ({ id: r.id, 檔名: r.name, 種類: typeInfo(r.type).name, 大小: sizeText(r.size), 加入: r.at?.slice(0, 10), 用在: r.owners.slice(0, 3).map((o) => titleOf(store.peek(o.id))).filter(Boolean), 用途: r.use || undefined, 狀態: r.state || undefined, 標籤: r.tags.length ? r.tags : undefined, 圖片描述: r.scene?.text || undefined });
// 只被私人內容用到的檔案，芝芝看不到；使用者自己放進檔案櫃的照一般內容處理
const seen = (r, ctx) => mine(ctx) || ((!r.obj || canShareWithAI(r.obj)) && r.owners.every((o) => canShareWithAI(store.peek(o.id))));
const list = async (ctx) => { await Promise.all([load(), warmFind(), loadTexts()]); return allRows().filter((r) => seen(r, ctx)); };
const boxBy = (name) => boxes().find((b) => b.id === name || b.title === String(name).trim());
function choose(rows, { files, query, type, folder, from, to, shots, newest, every }) {
  if (files?.length) return files.map((f) => rows.find((r) => r.id === f || r.obj?.id === f) || rows.find((r) => r.name === f) || rows.find((r) => r.base === f) || fail(`找不到「${f}」這個檔案`)); if (![query, type, folder, from, to, shots, newest, every].some(Boolean)) fail('要說是哪幾個檔案：檔名、種類或資料夾');
  let l = rows; if (folder) { const b = boxBy(folder); if (!b) fail(`沒有「${folder}」這個資料夾`); l = inBox(b, rows); } l = filterRows(l, { q: query || '', type: type || '', sort: 'old' }); if (shots) l = l.filter(isShot); if (from || to) l = l.filter((r) => r.at && (!from || dateOf(r.at) >= from) && (!to || dateOf(r.at) <= to)); if (newest) l = latestOf(l); return l.length ? l : fail('沒有符合的檔案');
}
/** 使用者說的用途、狀態要對得上現成的選項；空的是拿掉 → [['state', '待處理']] */
const labelsIn = (a) => Object.keys(LABELS).filter((f) => a[f] !== undefined && a[f] !== null).map((f) => { const v = String(a[f]).trim(); if (!v || /^(?:無|沒有|不標)$/.test(v)) return [f, '']; return [f, labelNamed(v, f)?.v || fail(`${LABELS[f].name}沒有「${v}」。現在有${optionsOf(f).join('、')}；要加新的，打開檔案的「標籤…」就能加。`)]; });
// 使用者自己說要看，就把畫面換過去；從流程、模型叫的只給連結
const show = async (to, ctx) => { if (ctx?.said) (await import('../../core/router.mjs')).go(to); return to; };
export async function find_files({ query = '', type = '', tag, folder, days, from: since, to: until, show: openIt, limit = 30, ...more }, ctx) {
  let l = filterRows(await list(ctx), { q: query, type }); const labels = labelsIn(more).filter(([, v]) => v); for (const [f, v] of labels) l = l.filter((r) => r[f] === v); if (tag) l = l.filter((r) => r.tags.includes(tag)); if (folder) { const b = boxBy(folder); l = b ? inBox(b, l) : fail(`沒有「${folder}」這個資料夾`); } if (days !== undefined) { const from = addDays(today(), -days); l = l.filter((r) => r.at && dateOf(r.at) >= from); } if (since || until) l = l.filter((r) => r.at && (!since || dateOf(r.at) >= since) && (!until || dateOf(r.at) <= until));
  if (openIt && l.length === 1) return { message: `打開了「${l[0].name}」`, data: l.map(short), ids: [l[0].obj?.id].filter(Boolean), open: await show('#/files/all?f=' + l[0].id, ctx) }; if (openIt && !l.length) return { message: `檔案櫃裡沒有「${query}」`, data: [], ids: [] };
  const some = l.slice(0, limit); const what = labels.map(([, v]) => v).join('、'); return { message: l.length ? `${what ? `${what}的` : ''}找到 ${l.length} 個${l.length > some.length ? `，先列 ${some.length} 個` : ''}` : what ? `沒有標成「${what}」的檔案` : '沒有符合的檔案', data: some.map(short), ids: some.map((r) => r.obj?.id).filter(Boolean), open: some.length === 1 ? '#/files/all?f=' + some[0].id : labels.length === 1 && some.length ? `#/files/${labels[0][0]}/${encodeURIComponent(labels[0][1])}` : undefined };
}
function names(rows, { pattern, find, replace = '', names: given, digits, start }) {
  if (given?.length) { if (given.length !== rows.length) fail(`有 ${rows.length} 個檔案，但給了 ${given.length} 個名字`); return plan(rows.map((r, i) => ({ ...r, name: r.ext && splitName(given[i])[1].toLowerCase() !== r.ext ? `${given[i]}.${r.ext}` : given[i] })), []).map((x, i) => ({ ...x, id: rows[i].id, from: rows[i].name, changed: x.to !== rows[i].name })); }
  if (find) return plan(rows, [{ ...newRule('replace'), find, to: replace }]); if (!pattern) fail('要說新名字的樣子，或要換掉哪些字');
  const first = Number.isFinite(+start) && start !== null && start !== '' && start !== undefined ? Math.max(0, Math.floor(+start)) : 1, w = Math.min(8, Math.max(1, Math.floor(+digits) || Math.max(2, String(rows.length + first - 1).length))), day = (iso) => (iso || '').slice(0, 10), made = rows.map((r, i) => pattern.replace(/\{原名\}/g, r.base).replace(/\{編號\}/g, String(i + first).padStart(w, '0')).replace(/\{日期\}/g, day(r.at)).replace(/\{拍攝日期\}/g, day(r.taken || r.at)));
  return plan(rows.map((r, i) => ({ ...r, name: r.ext ? `${splitName(made[i])[1].toLowerCase() === r.ext ? splitName(made[i])[0] : made[i]}.${r.ext}` : made[i] })), []).map((x, i) => ({ ...x, from: rows[i].name, changed: x.to !== rows[i].name }));
}
// 沒說改成什麼：打開批次改名的畫面，規則和結果都看得到
async function openRenaming({ type, query, newest }) { const to = '#/files/all?do=rename' + Object.entries({ type, q: query, newest: newest && 1 }).filter(([, v]) => v).map(([k, v]) => `&${k}=${encodeURIComponent(v)}`).join(''); (await import('../../core/router.mjs')).go(to); return { message: '打開批次改名了，選好怎麼改，先看過新名字再套用', open: to }; }
export async function rename_files(args, ctx) { if (!args.pattern && !args.find && !args.names?.length) return openRenaming(args); const l = names(choose(await list(ctx), args), args).filter((x) => x.changed && !x.problem); if (!l.length) fail('名字都一樣，沒有要改的'); rename(l.map((x) => ({ id: x.id, to: x.to }))); return { message: `改好 ${l.length} 個檔名`, data: l.slice(0, 40).map((x) => `${x.from} → ${x.to}`), ids: l.map((x) => rowOf(x.id)?.obj?.id).filter(Boolean) }; }
const tagged = (r, a) => [...new Set([...r.tags, ...(a.add || [])])].filter((t) => !a.remove?.includes(t));
/** 真的會變的那幾個 → [{ r, before, after }] */
function tagPlan(rows, a) {
  const labels = labelsIn(a); if (!a.add?.length && !a.remove?.length && !labels.length) fail('要說加哪些標籤，或設成什麼用途、狀態'); const now = Object.fromEntries(labels), say = (use, state, tags) => [state, use, ...tags.map((t) => '#' + t)].filter(Boolean).join('・') || '沒有標籤';
  return choose(rows, a).map((r) => ({ r, before: say(r.use, r.state, r.tags), after: say(now.use ?? r.use, now.state ?? r.state, tagged(r, a)) })).filter((x) => x.before !== x.after);
}
export async function tag_files(args, ctx) {
  const l = tagPlan(await list(ctx), args), ids = l.map((x) => x.r.id); if (!l.length) return { message: '本來就是這樣了，沒有要改的' };
  const got = store.tx(ids.length > 1 ? `改 ${ids.length} 個檔案的標籤` : '改標籤', () => { for (const [f, v] of labelsIn(args)) setLabel(ids, f, v); if (args.add?.length || args.remove?.length) addTags(ids, args.add || [], args.remove || []); return ids.map(objOf); });
  return { message: `${l.length} 個檔案的標籤改好了`, data: l.slice(0, 40).map((x) => `${x.r.name}：${x.after}`), ids: got };
}
/** 要看哪幾張：是圖、可以給模型看、還沒看過的 */
function pictures(args, rows) { const l = choose(rows, { ...args, ...(!args.files?.length && { type: 'image' }) }).filter((r) => r.type === 'image'); if (!l.length) fail('這不是圖片，看不了'); const ok = l.filter(mayShow); if (!ok.length) fail('這張圖在鎖起來、或不給芝芝看的內容裡，不會送出去'); const fresh = args.again ? ok : ok.filter((r) => !r.scene); return { list: (fresh.length ? fresh : ok).slice(0, MOST), held: l.length - ok.length, more: Math.max(0, fresh.length - MOST) }; }
export async function describe_image(args, ctx) {
  const why = blind(); if (why) return { message: why.text, open: why.to }; const { list: l, more } = pictures(args, await list(ctx)), r = await withJob('看圖', l.length, (j) => { ctx?.signal?.addEventListener('abort', () => job.peek()?.stop(), { once: true }); return describe(l, j); }); if (!r.done.length) fail(r.why || (r.stopped ? '停下來了，還沒看任何一張' : '這次沒有看成，再試一次')); const one = r.done.length === 1 && r.done[0];
  return { message: one ? `「${one.name}」：${one.text}` : `看好 ${r.done.length} 張，描述存好了，之後搜尋得到${r.failed ? `。有 ${r.failed} 張沒看成` : ''}${more ? `。還有 ${more} 張，可以再說一次` : ''}`, data: r.done.map((x) => ({ 檔名: x.name, 描述: x.text, 關鍵字: x.words })), ids: r.done.map((x) => objOf(x.id)), open: one ? '#/files/all?f=' + one.id : undefined, undo: r.undo };
}
async function proposal(args, ctx) {
  const rows = await list(ctx), { suggest } = await import('./tidy-rules.mjs'); if (args.plan?.length) return args.plan.map((p) => ({ r: choose(rows, { files: [p.file] })[0], folder: p.folder.trim(), why: p.why || '' })).filter((x) => x.folder);
  const l = args.files?.length || args.query || args.type || args.folder ? choose(rows, args) : rows.filter((r) => !r.boxes.length); return suggest(l.map(forTidy), { rows, boxes: boxes() }).map((x) => ({ r: rowOf(x.id), folder: x.folder, why: x.why }));
}
/** 真的放進去：同名的資料夾沿用，沒有的才建 */
export function applyTidy(items, label) { return store.tx(label || `整理 ${items.length} 個檔案`, () => { const at = new Map(boxes().filter((b) => !b.rule).map((b) => [b.title, b.id])); for (const { id, folder } of items) { if (!at.has(folder)) at.set(folder, newBox(folder).id); putIn([id], at.get(folder)); } return at.size; }); }
export async function organize_files(args, ctx) { const l = await proposal(args, ctx); if (!l.length) return { message: '沒有需要整理的檔案，都放好了。' }; applyTidy(l.map((x) => ({ id: x.r.id, folder: x.folder }))); return { message: `${l.length} 個檔案放進 ${new Set(l.map((x) => x.folder)).size} 個資料夾`, data: l.slice(0, 60).map((x) => `${x.r.name} → ${x.folder}`), open: '#/files', ids: l.map((x) => rowOf(x.r.id)?.obj?.id).filter(Boolean) }; }
/** 開資料夾：放在筆記，或放在檔案櫃 */
export async function new_folder({ name = '', where }) {
  const title = String(name).trim(); if (!title) fail('要說資料夾叫什麼'); if (where !== 'notes') return new_file_folder({ name: title });
  const { folders, ensureFolder, folderPath } = await import('../notes/data.mjs'), had = folders().find((f) => f.title === title), id = had?.id || ensureFolder(title); if (!id) fail('這個名字留給收件箱了，換一個'); return { message: had ? `筆記裡本來就有「${folderPath(id)}」了` : `在筆記開好「${title}」了`, ids: [id], open: '#/notes/folder/' + id };
}
/** 開資料夾。同一筆只開一個；有同名、還沒有主人的就連過去，不另外開。檔案一個都不會動 */
export function new_file_folder({ name = '', from }) {
  const owner = from ? store.peek(from) : null; if (from && (!owner || owner.deletedAt)) fail('要連的那一筆已經不在了，資料夾先不開'); const title = String(name).trim() || (owner ? titleOf(owner) : ''); if (!title) fail('要說資料夾叫什麼');
  const plain = boxes().filter((b) => !b.rule), link = owner && { ownerId: owner.id, links: [{ to: owner.id, rel: '檔案' }] }, had = (owner && plain.find((b) => b.ownerId === owner.id)) || plain.find((b) => b.title === title && !(owner && b.ownerId));
  if (had && owner && !had.ownerId) store.update(had.id, { ...link, links: [...(had.links || []), ...link.links] }, { label: `「${had.title}」連到「${titleOf(owner)}」` }); const box = had || newBox(title, link || {});
  return { message: had ? `「${box.title}」本來就有了` : `在檔案櫃開好「${box.title}」了`, ids: [box.id], open: '#/files/box/' + box.id };
}
export async function find_duplicates({ similar }, ctx) {
  const rows = await list(ctx), { scanSame, scanLike } = await import('./scan.mjs'), same = await scanSame(rows), like = similar ? await scanLike(rows) : [], save = same.reduce((n, g) => n + g.slice(1).reduce((s, r) => s + r.size, 0), 0);
  return { message: same.length || like.length ? [same.length && `${same.length} 組完全一樣，可以省 ${sizeText(save)}`, like.length && `${like.length} 組很像的圖`].filter(Boolean).join('，') : '沒有重複的檔案', data: { 一樣: same.slice(0, 20).map((g) => g.map((r) => r.name)), 很像: like.slice(0, 20).map((g) => g.map((r) => r.name)) }, open: same.length || like.length ? await show('#/files/same' + (same.length ? '' : '?tab=like'), ctx) : '#/files/same' };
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
  tag_files: async (a, ctx) => tagPlan(await list(ctx), a).map((x) => ({ title: x.r.name, before: x.before, after: x.after })),
  describe_image: async (a, ctx) => { const { list: l, held, more } = pictures(a, await list(ctx)), p = viewer(); return { text: [`送出 ${l.length} 張圖給「${p.name}」看，寫成描述和關鍵字，存在圖片上，之後搜尋得到。`, `${cost(l.length, p)}。`, held && `有 ${held} 張在鎖起來或不給芝芝看的內容裡，不會送。`, more && `一次最多 ${MOST} 張，剩下 ${more} 張下次再看。`].filter(Boolean).join(''), items: l.map((r) => ({ icon: 'image', title: r.name, sub: sizeText(r.size) })) }; },
  organize_files: async (a, ctx) => (await proposal(a, ctx)).map((x) => ({ title: x.r.name, before: '還沒分類', after: `${x.folder}${x.why ? `（${x.why}）` : ''}` }))
};
