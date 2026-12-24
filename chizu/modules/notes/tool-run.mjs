// 筆記工具真正做事的地方：run 執行、preview 先給差異、match 沒有模型時認句子。
import { store } from '../../core/store.mjs';
import { search } from '../../core/search.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { place } from '../../ai/context.mjs';
import { snapshot, versionsOf, restoreVersion } from '../../core/versions.mjs';
import { addDays, today, fmtAgo } from '../../core/time.mjs';
import { mdToBlocks, blocksToMd } from '../../fmt/md.mjs';
import { diffBlocks, summarizeDiff, blockText } from '../../text/diff.mjs';
import { createNote, noteFrom, putNote, noteFields, findNote, readNote, nameOf, folderPath, homeOf, ensureFolder, insideOf, cleanTags, typeOf, isSealed, plain, INBOX } from './data.mjs';
import { backlinksOf, outlinksOf } from './links.mjs';
import * as ops from './ops.mjs';
import { NO_NOTE, askNote, noteArg, notesIn, openNote, saysHere, whichNote } from './which.mjs';
import { say as heard } from './say.mjs';

const short = (t, n = 24) => { const s = [...String(t || '')]; return s.length > n ? s.slice(0, n).join('') + '…' : s.join(''); };
const say = (n) => `「${short(nameOf(n))}」`, open = (n) => '#/notes/' + n.id;
const refs = (a) => { const l = (a.ids?.length ? a.ids : [a.id]).filter(Boolean); if (!l.length) throw new Error('沒有說是哪一則筆記。'); return [...new Map(l.map((x) => { const n = findNote(x); return [n.id, n]; })).values()]; };
// 芝芝要讀內容：上鎖、標成不給芝芝看的都擋下來
const allow = (n, ctx) => { if (ctx?.source === 'ai' && !canShareWithAI(n)) throw new Error(`${say(n)}設成不給芝芝看。`); return n; };
const body = async (a, ctx) => { const r = await readNote(a.id); allow(r.note, ctx); return r; };
const toMd = (md) => { const r = mdToBlocks(String(md || '')); return r.title ? [...(r.blocks[0]?.type === 'heading' ? [] : [{ ...mdToBlocks('x').blocks[0], type: 'heading', level: 1, content: r.title }]), ...r.blocks] : r.blocks; };
const pickBlock = (blocks, id) => { const i = blocks.findIndex((b) => b.id === id); if (i < 0) throw new Error('這則筆記裡找不到那一塊，可能已經改過或刪掉了。先用 get_note 重新拿一次。'); return i; };
// 一塊連同縮排在它底下的那些
const family = (blocks, i) => { let j = i + 1; while (j < blocks.length && (blocks[j].indent || 0) > (blocks[i].indent || 0)) j++; return j; };

// ---------- 先算出改完的樣子，預覽和執行用同一份 ----------
const plan = {
  async update_note(a, ctx) {
    const { note, blocks } = await body(a, ctx), patch = {};
    if (a.title !== undefined) patch.title = String(a.title).trim();
    if (a.markdown !== undefined) { const r = mdToBlocks(a.markdown), next = r.title && !patch.title && r.title !== note.title ? toMd(a.markdown) : r.blocks; Object.assign(patch, noteFields({ blocks: ops.keepIds(blocks, next) })); }
    if (a.tags) patch.tags = cleanTags(a.tags);
    if (a.add_tags || a.remove_tags) { const drop = cleanTags(a.remove_tags); patch.tags = cleanTags([...(patch.tags || note.tags || []), ...cleanTags(a.add_tags)]).filter((t) => !drop.includes(t)); }
    for (const k of ['color', 'icon', 'pinned']) if (a[k] !== undefined) patch[k] = a[k] || (k === 'pinned' ? false : null);
    if (a.type) patch.type = typeOf(a.type).id;
    return { note, before: blocks, patch, folder: a.folder };
  },
  async append_block(a, ctx) {
    const { note, blocks } = await body(a, ctx), add = toMd(a.markdown);
    if (!add.length) throw new Error('沒有要加的內容。');
    const at = a.after ? family(blocks, pickBlock(blocks, a.after)) : a.at === 'start' ? 0 : lastFilled(blocks);
    return { note, before: blocks, patch: noteFields({ blocks: [...blocks.slice(0, at), ...add, ...blocks.slice(at)] }) };
  },
  async update_block(a, ctx) {
    const { note, blocks } = await body(a, ctx), i = pickBlock(blocks, a.block), old = blocks[i];
    let next = [old];
    if (a.markdown !== undefined) { next = toMd(a.markdown); if (!next.length) next = [{ ...old, content: '' }]; next = next.map((b, k) => ({ ...b, ...(k === 0 && { id: old.id, ...(old.type === 'checkbox' && b.type === 'paragraph' && { type: 'checkbox', checked: old.checked }) }), indent: (b.indent || 0) + (old.indent || 0) })); }
    if (a.checked !== undefined) next[0] = { ...next[0], ...(next[0].type === 'checkbox' ? {} : { type: 'checkbox' }), checked: !!a.checked };
    return { note, before: blocks, patch: noteFields({ blocks: [...blocks.slice(0, i), ...next, ...blocks.slice(i + 1)] }) };
  },
  async move_block(a, ctx) {
    const { note, blocks } = await body(a, ctx), i = pickBlock(blocks, a.block), j = family(blocks, i), part = blocks.slice(i, j), rest = [...blocks.slice(0, i), ...blocks.slice(j)];
    if (a.to) {
      const to = await body({ id: a.to }, ctx), shift = part[0].indent || 0;
      if (to.note.id !== note.id) return { note, before: blocks, patch: noteFields({ blocks: rest }), other: { note: to.note, before: to.blocks, patch: noteFields({ blocks: [...to.blocks, ...part.map((b) => ({ ...b, indent: (b.indent || 0) - shift }))] }) } };
    }
    const mark = a.after || a.before;
    if (!mark) throw new Error('要說移到哪一塊的前面或後面，或移到哪一則筆記。');
    const at = pickBlock(rest, mark), to = a.after ? family(rest, at) : at;
    return { note, before: blocks, patch: noteFields({ blocks: [...rest.slice(0, to), ...part, ...rest.slice(to)] }) };
  }
};
const lastFilled = (blocks) => { let n = blocks.length; while (n && blocks[n - 1].type === 'paragraph' && !blocks[n - 1].content) n--; return n; };
const apply = async (p, label) => {
  await snapshot(p.note.id, '改寫之前');
  store.tx(label, () => {
    const { title, ...patch } = p.patch;
    if (p.folder !== undefined) patch.folderId = ensureFolder(p.folder);
    if (Object.keys(patch).length) store.update(p.note.id, patch);
    if (title !== undefined && title !== p.note.title) ops.rename(p.note.id, title);
    if (p.other) store.update(p.other.note.id, p.other.patch);
  });
  return store.peek(p.note.id);
};
// 逐項列出會變的地方，給確認卡用
function changesOf(p) {
  const out = [], { patch, note } = p, title = nameOf(note);
  if (patch.title !== undefined && patch.title !== note.title) out.push({ title, field: '標題', from: note.title || '（沒有）', to: patch.title });
  if (patch.tags) out.push({ title, field: '標籤', from: (note.tags || []).map((t) => '#' + t).join(' ') || '（沒有）', to: patch.tags.map((t) => '#' + t).join(' ') || '（沒有）' });
  if (p.folder !== undefined) out.push({ title, field: '位置', from: folderPath(homeOf(note)), to: p.folder || INBOX });
  if (patch.pinned !== undefined) out.push({ title, field: '釘選', from: note.pinned ? '有' : '沒有', to: patch.pinned ? '有' : '沒有' });
  if (patch.type) out.push({ title, field: '類型', from: typeOf(note.type).full, to: typeOf(patch.type).full });
  if (patch.blocks) for (const d of diffBlocks(p.before, patch.blocks)) if (d.op !== 'same') out.push({ title, field: { add: '新增', del: '刪掉', edit: '改寫', move: '移動' }[d.op], from: d.op === 'add' ? '' : short(plain(blockText(d.a)), 120), to: d.op === 'del' ? '' : short(plain(blockText(d.b)), 120) });
  if (p.other) out.push(...changesOf(p.other));
  return out;
}
const diffOf = (name) => async (a) => { const p = await plan[name](a), l = changesOf(p); return { text: `會改${say(p.note)}：${p.patch.blocks ? summarizeDiff(diffBlocks(p.before, p.patch.blocks)).text : `${l.length} 個地方`}`, changes: l }; };
const listed = (verb) => async (a) => { const l = refs(a); return { text: `會${verb} ${l.length} 則筆記`, items: l.map((n) => n.id) }; };

export const preview = {
  update_note: diffOf('update_note'), append_block: diffOf('append_block'), update_block: diffOf('update_block'), move_block: diffOf('move_block'),
  link_notes: async (a) => ({ text: `會把${say(findNote(a.from))}連到${say(findNote(a.to))}${a.rel ? `（${a.rel}）` : ''}` }),
  merge_notes: async (a) => { const l = refs(a); return { text: `會把 ${l.length} 則合成「${a.title || nameOf(l[0])}」，原本的${a.keep ? '留著' : '移到垃圾桶'}`, items: l.map((n) => n.id) }; },
  split_note: async (a) => { const { note, blocks } = await readNote(a.id); if (a.blocks?.length) return { text: `會把 ${a.blocks.length} 塊從${say(note)}拆成新的一則` }; const c = ops.splitChoices(blocks), pick = c.find((x) => x.level === a.level) || c[0]; return pick ? { text: `會把${say(note)}拆成 ${pick.titles.length} 則：`, items: pick.titles.map((title) => ({ title })) } : { text: `${say(note)}沒有標題可以照著拆` }; },
  archive_note: async (a) => listed(a.archived === false ? '取消封存' : a.deep ? '深度封存' : '封存')(a),
  delete_note: listed('刪除（移到垃圾桶，30 天內可以放回來）'),
  restore_version: async (a) => { const note = findNote(a.id), { v } = await olderOf(note, a.version); if (!v) return { text: `${say(note)}沒有更早的版本` }; return { text: `會讓${say(note)}回到${fmtAgo(v.at)}的版本。現在的內容會先留一份`, changes: changesOf({ note, before: note.blocks || [], patch: { title: v.data.title, blocks: v.data.blocks || [] } }) }; }
};

export const run = {
  async create_note({ url, folder, folderId, ...a }, ctx) {
    if (!a.title && !a.markdown && !a.text && !a.files?.length && !a.blocks?.length && !url) throw new Error('要記什麼？給我內容或標題。');
    const n = await createNote({ ...a, folder, folderId, ...(url && { sourceUrl: url, ...(!a.markdown && !a.text && !a.blocks?.length && { markdown: url }) }), source: ctx.source || 'user' });
    return { message: `記好了：${say(n)}${homeOf(n) ? `，放在${folderPath(n.folderId)}` : ''}`, ids: [n.id], open: open(n), data: { id: n.id, title: nameOf(n) } };
  },
  async create_batch_notes({ items }, ctx) {
    if (!items?.length) throw new Error('沒有給要新增的筆記。');
    const ready = []; for (const x of items) ready.push(await noteFrom({ ...x, source: ctx.source || 'user' }));
    const made = store.tx(`新增 ${ready.length} 則筆記`, () => ready.map((f) => putNote(f)));
    return { message: `新增了 ${made.length} 則筆記`, ids: made.map((n) => n.id), open: '#/notes/smart/all', data: made.map((n) => ({ id: n.id, title: nameOf(n) })) };
  },
  async get_note(a, ctx) {
    const { note, blocks, title } = await body(a, ctx);
    return { message: `讀了${say(note)}`, ids: [note.id], data: { id: note.id, title, markdown: blocksToMd({ ...note, title: '', blocks }), tags: note.tags || [], folder: folderPath(homeOf(note)), type: typeOf(note.type).full, createdAt: note.createdAt, updatedAt: note.updatedAt, linksTo: outlinksOf(note.id).map((l) => l.name).slice(0, 20), linkedFrom: backlinksOf(note.id).map((l) => nameOf(l.note)).slice(0, 20), ...(a.blocks && { blocks: blocks.map((b) => ({ id: b.id, type: b.type, text: short(plain(blockText(b)), 200), ...(b.type === 'checkbox' && { checked: !!b.checked }) })) }) } };
  },
  async update_note(a, ctx) { const p = await plan.update_note(a, ctx), n = await apply(p, `修改${say(p.note)}`); return { message: `改好了${say(n)}`, ids: [n.id], open: open(n) }; },
  async append_block(a, ctx) { const p = await plan.append_block(a, ctx), n = await apply(p, `在${say(p.note)}加一段`); return { message: `加到${say(n)}了`, ids: [n.id], open: open(n) }; },
  async update_block(a, ctx) { const p = await plan.update_block(a, ctx), n = await apply(p, `改${say(p.note)}的一塊`); return { message: `改好了${say(n)}裡的那一塊`, ids: [n.id], open: `${open(n)}?b=${a.block}` }; },
  async move_block(a, ctx) { const p = await plan.move_block(a, ctx), n = await apply(p, '移動一塊'), to = p.other ? store.peek(p.other.note.id) : n; return { message: p.other ? `移到${say(to)}了` : '換好位置了', ids: [n.id, ...(p.other ? [to.id] : [])], open: `${open(to)}?b=${a.block}` }; },
  async search_notes({ query = '', folder, tag, type, days, limit = 12 }, ctx) {
    const inside = folder ? insideOf(folderId(folder)) : null, since = days ? addDays(today(), -days) : null, t = tag?.replace(/^#/, '');
    const ok = (n) => (!inside || inside.has(n.folderId)) && (!t || (n.tags || []).includes(t)) && (!type || n.type === type) && (!since || n.updatedAt >= since) && !(ctx.source === 'ai' && !canShareWithAI(n));
    const hits = query.trim() ? (await search(query, { kinds: ['note'], limit: 200, forAI: ctx.source === 'ai' })).filter((h) => ok(h.object)).map((h) => ({ n: h.object, text: h.hits?.[0]?.snippet })) : store.all('note').filter((n) => ok(n) && !isSealed(n)).sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)).map((n) => ({ n, text: n.excerpt }));
    const top = hits.slice(0, Math.min(50, limit));
    return { message: hits.length ? `找到 ${hits.length} 則${query ? `和「${short(query)}」有關的` : ''}筆記` : `沒有找到${query ? `「${short(query)}」` : '符合的筆記'}`, ids: top.map((h) => h.n.id), data: top.map(({ n, text }) => ({ id: n.id, title: nameOf(n), text: short(text || n.excerpt, 160), tags: n.tags || [], folder: folderPath(homeOf(n)), updatedAt: n.updatedAt })) };
  },
  async link_notes({ from, to, rel = '相關' }) { const a = findNote(from), b = findNote(to); if (a.id === b.id) throw new Error('這是同一則筆記。'); store.link(a.id, b.id, rel); return { message: `把${say(a)}連到${say(b)}了`, ids: [a.id, b.id], open: open(a) }; },
  async merge_notes(a) { const n = await ops.mergeNotes(refs(a).map((x) => x.id), a); return { message: `合成${say(n)}了`, ids: [n.id], open: open(n) }; },
  async split_note(a) { const { note, blocks } = await readNote(a.id), c = ops.splitChoices(blocks), made = await ops.splitNote(note.id, a.blocks?.length ? { ids: a.blocks, title: a.title } : { level: c.find((x) => x.level === a.level)?.level ?? c[0]?.level }); return { message: `拆出 ${made.length} 則筆記`, ids: [note.id, ...made.map((n) => n.id)], open: open(note), data: made.map((n) => ({ id: n.id, title: n.title })) }; },
  async export_note(a, ctx) { const l = refs(a).map((n) => allow(n, ctx)), { exportNotes } = await import('./files.mjs'), name = await exportNotes(l.map((n) => n.id), a.format); return { message: name ? `存成「${name}」了` : '打開列印視窗了，選「儲存為 PDF」', ids: l.map((n) => n.id) }; },
  async archive_note(a) {
    const l = refs(a);
    if (a.deep && a.archived !== false) { await (await import('./pack.mjs')).deepArchive(l.map((n) => n.id)); return { message: `深度封存了 ${l.length} 則`, ids: l.map((n) => n.id) }; }
    if (a.archived === false) { const { wakeUp } = await import('./pack.mjs'); for (const n of l) if (n.packed) await wakeUp(n.id); }
    ops.archive(l.map((n) => n.id), a.archived !== false);
    return { message: `${a.archived === false ? '取消封存' : '封存'}了${l.length === 1 ? say(l[0]) : ` ${l.length} 則筆記`}`, ids: l.map((n) => n.id) };
  },
  async restore_version(a) {
    const note = findNote(a.id), { list, v } = await olderOf(note, a.version);
    if (!v) throw new Error(!list.length ? `${say(note)}還沒有舊的版本。` : a.version ? `只有 ${list.length} 個舊版本。` : `${say(note)}現在和之前的版本一樣，沒有東西要改回去。`);
    await restoreVersion(note.id, v.key);
    return { message: `${say(note)}回到${fmtAgo(v.at)}的版本了`, ids: [note.id], open: open(note), data: list.slice(0, 20).map((x, i) => ({ version: i + 1, at: x.at, reason: x.label || x.reason })) };
  },
  async delete_note(a) { const l = refs(a); ops.trash(l.map((n) => n.id)); return { message: `${l.length === 1 ? say(l[0]) : `${l.length} 則筆記`}移到垃圾桶了`, ids: l.map((n) => n.id) }; }
};
function folderId(name) { const f = store.peek(name) || store.all('folder').find((x) => x.title === String(name).split(/[/／]/).pop().trim()); if (!f) throw new Error(`沒有叫「${name}」的資料夾。`); return f.id; }

/** 要回到哪一版。最近一份常常是剛打開時留的、內容一模一樣，所以沒指定第幾個時，找第一份真的不一樣的 */
async function olderOf(note, nth) {
  const list = await versionsOf(note.id), of = (n) => JSON.stringify([n.title || '', n.blocks || []]), now = of(note); return { list, v: nth ? list[nth - 1] : list.find((x) => of(x.data) !== now) };
}

// ---------- 沒有模型時，從句子認出要做什麼 ----------
const QUOTED = '[「『"]?(.+?)[」』"]?';
const known = (name) => { try { return findNote(name.trim()); } catch { return null; } };
const one = (m, score, more) => { const n = m && known(m[1]); return n ? { args: { id: n.id, ...more }, score } : null; };
const FORMAT = { pdf: 'pdf', word: 'docx', docx: 'docx', markdown: 'md', md: 'md', 網頁: 'html', html: 'html', json: 'json' }, KIND = '(PDF|Word|docx|Markdown|md|網頁|HTML|JSON)(?:檔案?|格式)?', PLEASE = /^(?:請|麻煩|幫我|我要|我想)+/;
const EXPORTS = [new RegExp(`^(?:把|將)?(.{0,40}?)(?:匯出|輸出|另存|存|轉|印|下載)(?:成|為|出)?\\s*(?:一份)?${KIND}$`, 'i'), new RegExp(`^(?:匯出|輸出|列印|印出來?|下載)(?:一下)?(.{1,40}?)(?:(?:成|為|的)\\s*${KIND})?$`, 'i'), /^(?:把|將)(.{1,40}?)(?:匯出|輸出|列印|印)(?:出來)?$/];
/** 「把今天的筆記匯出成 PDF」「匯出這則筆記」：要說得出是筆記才接，簡報、試算表的匯出不是這一支 */
async function exportIn(t, ctx) {
  const s = t.trim().replace(PLEASE, '').replace(/[。！!]$/, ''), m = EXPORTS.map((r) => r.exec(s)).find(Boolean); if (!m) return null;
  if (!m[1].trim() && !openNote() && otherOpen()) return null;                          // 「匯出成 PDF」：眼前是簡報、試算表，就不是在說筆記
  const raw = m[1].trim(), format = FORMAT[m[2]?.toLowerCase()] || (/印/.test(s) ? 'pdf' : ''), often = await notesIn(raw), more = { ...(format && { format }) }, askFormat = !format && { field: 'format', text: '要存成哪一種？', options: [['pdf', 'PDF'], ['docx', 'Word'], ['md', 'Markdown'], ['html', '網頁']].map(([value, label]) => ({ value, label })) }, done = (got, first) => ({ args: { ...got, ...more }, score: 0.93, ask: [first, askFormat].filter(Boolean) });
  if (often) return often.ids.length ? done({ ids: often.ids }) : ((q) => (q ? done({}, { ...q, text: `${often.when}還沒有寫筆記，要匯出哪一則？` }) : done({ id: NO_NOTE })))(askNote('id', {}, '匯出'));
  if (!/筆記/.test(raw) && !saysHere(raw)) { const n = known(raw.replace(/^[「『]|[」』]$/g, '')); return n ? done({ id: n.id }) : null; }
  const got = await noteArg(raw, 'id', ctx, '匯出'); return !got || (got.ask && raw && !/筆記|[這那]一?[則篇]/.test(raw)) ? null : done(got.args, got.ask?.[0]);
}
const BACK = /^(?:把|將)?(.{0,40}?)(?:恢復|還原|回復|回到|退回|改回|變回)(?:到|成|為)?\s*(?:(上上|上|前)(?:一)?個?版本?|之前的(?:版本|樣子|內容)|(?:修改|改)(?:之)?前(?:的(?:版本|樣子))?)(?:的(?:樣子|內容))?$/;
const BACK2 = /^(?:恢復|還原|回復)(.{1,40}?)(?:到|成)?\s*(?:(上上|上|前)(?:一)?個?版本?|之前的(?:版本|樣子|內容)|(?:修改|改)(?:之)?前(?:的(?:版本|樣子))?)$/;          // 「恢復這則筆記改之前的樣子」
/** 「恢復上一版」：打開的是筆記就先給看差別，沒打開就問是哪一則。說了名稱的由時光機那一支接，它什麼東西都找得到 */
async function backIn(t, ctx) {
  const s = t.trim().replace(PLEASE, '').replace(/[。！!]$/, ''), m = BACK.exec(s) || BACK2.exec(s); if (!m || !(saysHere(m[1]) || /筆記/.test(m[1])) || (!m[1].trim() && otherOpen())) return null;
  const got = await noteArg(m[1], 'id', ctx, '改回去'); return got && { ...got, args: { ...got.args, ...(m[2] === '上上' && { version: 2 }) }, score: 0.94 };
}
/** 眼前打開的是別種東西（文件、畫布…），「上一版」說的就不是筆記 */
const otherOpen = () => { const o = store.peek(place.peek()?.ids?.[0]); return !!o && o.kind !== 'note'; };
export const match = {
  create_note: (t) => { const m = /^(?:請|麻煩)?(?:你)?(?:幫我)?(?:記下來|記下|記一下|寫下來?|(?:新增|新建|建立|記|寫|開|做|加)(?:一?[則篇個]|下)?新?的?筆記|新筆記|筆記)[：:，,\s]+([\s\S]+)$/.exec(t); return m ? { args: { text: m[1].trim() }, score: 0.86 } : null; },
  search_notes: (t) => { const m = /^(?:請|幫我)?(?:找|搜尋|搜|查)(?:一下|看看)?(?:我的|有沒有)?(?:筆記(?:裡|中)?(?:的|有)?[：:\s]*(.+)|(?:關於|提到|寫到|有)?(.+?)的筆記)$/.exec(t); return m ? { args: { query: (m[1] || m[2]).trim() }, score: 0.84 } : null; },
  get_note: (t) => one(new RegExp(`^(?:打開|開啟|看|讀)(?:一下)?${QUOTED}(?:這|那)?(?:則|篇)?(?:的)?筆記$`).exec(t), 0.8),
  append_block: async (t, ctx) => { const m = new RegExp(`^(?:在|幫我在)${QUOTED}(?:這|那)?(?:則|篇)?(?:的)?(?:筆記)?(?:的)?(?:最)?(?:後面|後|裡面|裡)(?:再)?(?:加上|加|補上|補|寫上|寫)(?:一段|一句|一行)?[：:，,\\s]*([\\s\\S]+)$`).exec(t.trim()), w = m && (await whichNote(m[1], ctx)), text = m?.[2].trim(); if (w?.id) return { args: { id: w.id, markdown: text }, score: 0.96 }; const q = w?.here && /[則篇]|筆記/.test(t.slice(0, t.indexOf(m[2]))) && (askNote('id', w, '加在') || NO_NOTE); return !q ? null : q === NO_NOTE ? { args: { id: NO_NOTE, markdown: text }, score: 0.96 } : { args: { markdown: text }, score: 0.96, ask: [q] }; },
  delete_note: (t) => one(new RegExp(`^(?:把)?(?:刪掉|刪除)${QUOTED}(?:這|那)?(?:則|篇)?(?:的)?筆記$`).exec(t) || new RegExp(`^把${QUOTED}(?:這|那)?(?:則|篇)?(?:的)?筆記(?:刪掉|刪除)$`).exec(t), 0.86),
  export_note: exportIn,
  restore_version: backIn,
  ...Object.fromEntries(['update_note', 'archive_note', 'split_note', 'merge_notes'].map((k) => [k, heard[k]]))
};
