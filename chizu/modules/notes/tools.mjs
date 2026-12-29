// 筆記的工具：寫、接著寫、修改、整理、每日筆記、匯出。芝芝、流程、快速記錄都從這裡走。
import { loadDraft as loadCalendarDraft } from '../calendar/draft-loader.mjs';
import { store } from '../../core/store.mjs';
import { noteQuestion } from '../../ai/chat-phrases.mjs';
import { dailyNote } from '../../ai/writing.mjs';
import { protectChanges, readable, writable } from './changes.mjs';
import { titleOf } from '../../core/registry.mjs';
import { quickFind, search } from '../../core/search.mjs';
import { snapshot } from '../../core/versions.mjs';
import { isDate, addDays } from '../../cal/day.mjs';
import { zonedToISO } from '../../cal/tz.mjs';
import { localTz, today, fmtRelDay } from '../../core/time.mjs';
import { mdToBlocks, blocksToMd } from '../../fmt/md.mjs';
import { newBlock, blocksToText } from '../../fmt/blocks.mjs';
import { NOTE_TYPES } from './types.mjs';
import { makeNote, daily, appendBlocks, setBlocks, textOf, nameOf, findFolder, folderPath, isUnder, filesBlocks, mergeNotes, renameLinks, keepIds, folders } from './data.mjs';

const S = (title, more) => ({ type: 'string', title, ...more }), L = (title, more) => ({ type: 'array', items: { type: 'string' }, title, ...more }), B = (title, more) => ({ type: 'boolean', title, ...more }), O = (properties, required = []) => ({ type: 'object', properties, required });
const TARGET = { id: S('筆記編號'), query: S('筆記的標題（不知道編號時）') }, FILES = { type: 'array', items: { type: 'object' }, title: '附件' }, day = async (v) => (v ? (await loadCalendarDraft()).readDate(v) : today());
// 工具的類別權限在 registry 檢查。列表、摘要和全文還要逐篇確認，避免傳出鎖定的標題與標籤。
const pathOf = (id, ctx) => folderPath(id).filter(f => readable(f, ctx)).map(titleOf).join('/');
const brief = (n, ctx) => ({ id: n.id, 標題: nameOf(n), 資料夾: pathOf(n.folderId,ctx) || undefined, 標籤: n.tags?.length ? n.tags : undefined, 開頭: n.excerpt, 更新: n.updatedAt?.slice(0, 16) });
function checkRead(o, ctx) {
  ctx?.signal?.throwIfAborted?.();
  if (!readable(o, ctx) || store.peek(o.id) !== o) throw Error('筆記已變動或沒有開放讀取');
  return o;
}
async function pickForRead(a, ctx) {
  const allow = o => readable(o, ctx);
  if (a.id && (store.peek(a.id)?.kind !== 'note' || !allow(store.peek(a.id)))) throw Error('找不到可以讀取的筆記');
  const o = await pick(a, { allow });
  return checkRead(o, ctx);
}
const strip = (s) => String(s || '').trim().replace(/^[「『《“"']+|[」』》”"']+$/g, '').trim();

/** 「旅行清單」是哪一篇 → { o, score }。完全一樣 > 名稱裡有 > 內容最像 */
export function findNote({ id, query } = {}) {
  if (id && store.peek(id)?.kind === 'note') return { o: store.peek(id), score: 1 }; const q = strip(query || id).toLowerCase(); if (!q) return null; const list = quickFind(q, { kinds: ['note'], limit: 5 }).filter((n) => !n.archived); if (!list.length) return null;
  const t = titleOf(list[0]).toLowerCase(); return { o: list[0], score: t === q ? 1 : list.length === 1 ? 0.85 : 0.5 + 0.35 * (q.length / t.length), more: list.length > 1 && t !== q ? list : null };
}
async function pick(a, { open = true, allow } = {}) {
  if (a.id && store.peek(a.id)?.kind !== 'note') throw Error('找不到指定的筆記');
  let hit = findNote(a), near = [];
  if (hit && allow && !allow(hit.o)) hit = null;
  if (!hit && !a.id && a.query) { const q = strip(a.query); near = (await search(q, { kinds: ['note'], limit: 3, filter: allow })).map(r => r.object).filter(n => store.peek(n.id) === n && (!allow || allow(n))); if (near[0] && textOf(near[0]).toLowerCase().includes(q.toLowerCase())) hit = { o: near[0] }; }   // 只是有幾個字一樣就不猜，免得改錯篇
  if (!hit) throw new Error(a.query ? `找不到「${strip(a.query)}」這篇筆記${near.length ? `，最接近的是${near.map((o) => `「${nameOf(o)}」`).join('、')}` : ''}` : '要說是哪一篇筆記');
  if (open && hit.o.secret) throw new Error(`「${nameOf(hit.o)}」上了鎖，要自己打開才看得到`); return hit.o;
}
function toMd(n, ctx) {
  // 結構化的引用也可能附有其他類別的標題或內部編號，未開放時整個區塊改用提示文字。
  const safe = blocks => blocks.map(b => {
    if (['ref','synced'].includes(b.type) && b.to && !readable(store.peek(b.to), ctx)) {
      return newBlock('paragraph', { content:'（未開放的連結）', indent:b.indent });
    }
    return b.cols ? { ...b, cols:b.cols.map(c => ({ ...c, blocks:safe(c.blocks || []) })) } : b;
  });
  return blocksToMd({ ...n, title:nameOf(n), blocks:safe(n.blocks || []) }, {
    frontmatter:false, nameOf:id => { const o = store.peek(id); return readable(o, ctx) ? titleOf(o) : null; }
  });
}
const read = (md) => mdToBlocks(md || '', { tex: true });
const NAMED = '[「『《]([^」』》]{1,60})[」』》]';

async function useDaily(date, blocks, ctx) {
  if (!date) throw Error('看不懂是哪一天');
  const existing = daily(date);
  if (existing) {
    const allow = !blocks.length && (!ctx?.source || ctx.source === 'user')
      ? o => readable(o,ctx) : await writable(ctx);
    if (daily(date) !== existing || !allow(existing)) throw Error('每日筆記或權限已變動，請重新確認');
  }
  ctx?.signal?.throwIfAborted?.();
  const n = existing || daily(date, {create:true});
  if (blocks.length) appendBlocks(n.id, blocks);
  return { message:blocks.length ? `寫進${fmtRelDay(date)}的每日筆記了` : `${fmtRelDay(date)}的每日筆記`,
    ids:[n.id], open:'#/notes/' + n.id };
}

export const noteTools = [
  { name: 'create_note', title: '新增筆記', icon: 'note', core: true, perm: 'create', keywords: '記下 寫下 筆記 文章 記錄 想法 心得 整理成筆記', desc: '寫一篇新的筆記。markdown 是內文（可以有標題、清單、- [ ] 待辦、表格、[[連結]]）；title 是標題，不要在內文重複寫。',
    params: O({ title: S('標題'), markdown: S('內容'), type: S('種類', { enum: NOTE_TYPES.filter((t) => !t.module).map((t) => t.id) }), folder: S('放進哪個資料夾（沒有會建一個，可以寫「學校/日文」）'), tags: L('標籤'), files: FILES, links: L('要連到的內容編號'), date: S('哪一天的（每日筆記用，YYYY-MM-DD）') }),
    brief: (a) => ['筆記', a.folder, a.tags?.map((t) => '#' + t).join(' ')].filter(Boolean).join('・'), preview: (a) => ({ text: a.title ? `新的筆記「${a.title}」` : '新的筆記', items: [{ title: a.title || '沒有標題', sub: blocksToText(read(a.markdown).blocks).slice(0, 80), icon: 'note' }] }),
    match(text) { const t = text.trim(), m = /^(?:請|幫我)?(?:記下|記一下|記下來|寫下|筆記|記錄一下|紀錄一下|寫(?:一)?篇筆記|新增筆記|開(?:一)?篇筆記)\s*[：:，,]?\s*([\s\S]+)$/.exec(t); if (!m || (/^筆記/.test(t) && !/^筆記\s*[：:]/.test(t))) return null; const lines = m[1].trim().split('\n'), short = lines.length === 1 && lines[0].length <= 30; return { args: short ? { title: lines[0] } : { title: lines.length > 1 && lines[0].length <= 40 ? lines[0].replace(/^#+\s*/, '') : '', markdown: lines.length > 1 && lines[0].length <= 40 ? lines.slice(1).join('\n').trim() : m[1].trim() }, score: /[：:]/.test(t.slice(0, 12)) ? 0.94 : 0.86 }; },
    async run(a,ctx) {
      const r = read(a.markdown), blocks = [...r.blocks, ...filesBlocks(a.files || [])]; let title = strip(a.title) || r.title || '';
      if (!title && blocks.length) { const t = blocksToText(r.blocks); if (t.length > 40) { const { suggestTitle } = await import('../../text/title.mjs'); title = suggestTitle(t) || ''; } }
      if (a.type === 'journal' || a.date) return useDaily(await day(a.date),blocks,ctx);
      const allow = (a.folder || a.links?.length) && await writable(ctx);
      ctx?.signal?.throwIfAborted?.();
      const { n, f } = store.tx('新增筆記', () => {
        const f = a.folder ? findFolder(a.folder, {create:true,allow}) : null;
        const n = makeNote({ title, blocks: blocks.length ? blocks : null, type: a.type || 'normal', folderId: f?.id || null,
          tags: (a.tags || []).map(t => t.replace(/^#/, '')),
          links: (a.links || []).filter(i => allow(store.peek(i))).map(to => ({ to, rel: '相關' })) });
        return { n, f };
      });
      return { message: `已寫下「${nameOf(n)}」${f ? `，放在「${titleOf(f)}」` : ''}`, ids: [n.id], open: '#/notes/' + n.id, data: brief(n) };
    } },
  { name: 'append_note', title: '接著寫進筆記', core: true, perm: 'update', keywords: '加到筆記 補上 接著寫 寫進', desc: '把內容接在一篇筆記的最後，或某個小標題底下（under）。不會動到原本的內容。', params: O({ ...TARGET, markdown: S('要加的內容'), under: S('加在哪個小標題底下'), files: FILES }, ['markdown']),
    async preview(a, { list:[o] }) { return { text: `會加在「${nameOf(o)}」${a.under ? `的「${a.under}」底下` : '的最後'}：`, items: [{ title: blocksToText(read(a.markdown).blocks).slice(0, 120), icon: 'plus' }] }; },
    match(text) { const m = new RegExp(`^(?:請|幫我)?(?:在|把|到)?\\s*${NAMED}\\s*(?:這篇|的?筆記)?(?:裡面?|裡頭|的?最後)?\\s*(?:加上?|補上?|寫上?|加一句|補一句|新增)\\s*[：:]?\\s*([\\s\\S]+)$`).exec(text.trim()), n = m && findNote({ query: m[1] }); return n && n.score > 0.8 ? { args: { id: n.o.id, markdown: m[2] }, score: 0.93 } : null; },
    async run(a, { list:[o] }) { const add = [...mdToBlocks(a.markdown, { keepTitle: true, tex: true }).blocks, ...filesBlocks(a.files || [])]; if (!add.length) throw new Error('沒有要加的內容'); appendBlocks(o.id, add, { under: a.under, label: `寫進「${nameOf(o)}」` }); return { message: `已加到「${nameOf(o)}」`, ids: [o.id], open: '#/notes/' + o.id }; } },
  { name: 'edit_note', title: '修改筆記內容', core: true, perm: 'update', keywords: '改寫 修改 潤稿 重寫 換掉', desc: '改一篇筆記的內文。只改幾個字用 find 和 replace；整篇重寫把新的完整內容放在 markdown（先用 read_note 讀過，沒有要改的地方照原樣留著）。', params: O({ ...TARGET, markdown: S('整篇新的內容'), find: S('要換掉的文字'), replace: S('換成') }),
    async preview(a, { list:[o] }) { return diffView(o, change(o, a)); },
    async run(a, { list:[o], check }) { const next = change(o, a); await snapshot(o.id, '芝芝修改前', { force: true }); check(); setBlocks(o.id, next, { label: `修改「${nameOf(o)}」` }); return { message: `已修改「${nameOf(o)}」，原本的版本留著`, ids: [o.id], open: '#/notes/' + o.id }; } },
  { name: 'update_note', title: '整理筆記', perm: 'update', keywords: '改標題 放進資料夾 加標籤 釘選 封存 搬到', desc: '改筆記的標題、資料夾、標籤、釘選、封存。不動內文。folder 填空字串是拿出資料夾。', params: O({ ...TARGET, ids: L('好幾篇的編號'), title: S('新的標題'), folder: S('放進哪個資料夾'), addTags: L('加上的標籤'), removeTags: L('拿掉的標籤'), pinned: B('釘選'), archived: B('封存') }), bulk: (a) => a.ids?.length || 1,
    preview(a, {list:l, allow, destination}) { return { items: l.map((o) => o.id), changes: l.slice(0, 5).flatMap((o) => [a.title && { title: nameOf(o), field: '標題', from: o.title, to: a.title }, a.folder !== undefined && { title: nameOf(o), field: '資料夾', from: allow(store.peek(o.folderId)) ? titleIf(o.folderId) : '', to: destination?.label || '（不放）' }, a.addTags?.length && { title: nameOf(o), field: '標籤', from: (o.tags || []).join('、'), to: [...(o.tags || []), ...a.addTags].join('、') }].filter(Boolean)) }; },
    match(text) { const m = new RegExp(`^(?:請|幫我)?把\\s*${NAMED}\\s*(?:這篇|的?筆記)?(?:放進|放到|搬到|移到|歸到)\\s*[「『]?(.+?)[」』]?(?:資料夾)?(?:裡面?)?[。.]?$`).exec(text.trim()), n = m && findNote({ query: m[1] }); return n && n.score > 0.8 ? { args: { id: n.o.id, folder: m[2] }, score: 0.9 } : null; },
    run(a, {list,allow}) {
      const tag = (l) => (l || []).map(t => t.replace(/^#/, ''));
      const f = store.tx(list.length > 1 ? `整理 ${list.length} 篇筆記` : `整理「${nameOf(list[0])}」`, () => {
        const folder = a.folder ? findFolder(a.folder, {create:true,allow}) : null;
        for (const o of list) {
          const p = {};
          if (a.title && list.length === 1) p.title = a.title;
          if (a.folder !== undefined) p.folderId = folder?.id || null;
          if (a.addTags || a.removeTags) p.tags = [...new Set([...(o.tags || []), ...tag(a.addTags)])].filter(t => !tag(a.removeTags).includes(t));
          if (a.pinned !== undefined) p.pinned = a.pinned;
          if (a.archived !== undefined) p.archived = a.archived;
          if (Object.keys(p).length) store.update(o.id, p);
          if (p.title) renameLinks(o.id, o.title, p.title, allow);
        }
        return folder;
      });
      return { message: list.length > 1 ? `整理好 ${list.length} 篇` : `「${nameOf(store.peek(list[0].id))}」整理好了${f ? `，放在「${titleOf(f)}」` : ''}`, ids: list.map(o => o.id) };
    } },
  { name: 'tidy_note', title: '排版筆記', perm: 'update', keywords: '排版 格式 標點 空格 整齊 全形 半形', desc: '整理一篇筆記的格式：中英文之間空格、全形標點、把手打的「- 」「1.」變成清單、收掉多餘的空行。不改文字內容。', params: O(TARGET),
    match(text) { const m = new RegExp(`^(?:請|幫我)?(?:幫|把|將)?\\s*${NAMED}\\s*(?:這篇|的?筆記)?(?:排版|排好|排整齊|整理格式)(?:一下)?[。.]?$|^(?:請|幫我)?(?:排版|整理格式)\\s*${NAMED}(?:這篇|的?筆記)?[。.]?$`).exec(text.trim()), n = m && findNote({ query: m[1] || m[2] }); return n && n.score > 0.8 ? { args: { id: n.o.id }, score: 0.93 } : null; },
    async preview(a, { list:[o] }) { const { tidyBlocks } = await import('../../text/tidy.mjs'); return diffView(o, tidyBlocks(o.blocks).blocks); },
    async run(a, { list:[o], check }) { const { tidyBlocks } = await import('../../text/tidy.mjs'), r = tidyBlocks(o.blocks); check(); if (!r.n) return { message: `「${nameOf(o)}」已經很整齊了` }; if (o.locked) throw new Error(`「${nameOf(o)}」設成只能看，要先解除保護`); await snapshot(o.id, '排版前', { force: true }); check(); setBlocks(o.id, r.blocks, { label: `排版「${nameOf(o)}」` }); return { message: `「${nameOf(o)}」排好了，動了 ${r.n} 處`, ids: [o.id], open: '#/notes/' + o.id }; } },
  { name: 'file_note', title: '歸類筆記', perm: 'update', keywords: '整理 分類 標籤 資料夾 歸檔', desc: '看內容替筆記補上標題、標籤和資料夾，不動內文。loose 是還沒有標籤也沒有資料夾的那些，一次最多 30 篇。', params: O({ ...TARGET, ids: L('好幾篇的編號'), loose: B('還沒歸類的') }), bulk: (a) => (a.loose ? 30 : a.ids?.length || 1),
    match(text) { const s = text.trim(); if (/^(請|幫我)?(整理|歸類|分類)(一下)?(還沒歸類的|散落的|沒有標籤的|我的|所有)?筆記[。.]?$/.test(s)) return { args: { loose: true }, score: 0.9 }; const m = new RegExp(`^(?:請|幫我)?(?:幫|把|將)?\\s*${NAMED}\\s*(?:這篇|的?筆記)?(?:歸類|分類|歸檔|加標籤)(?:一下)?[。.]?$`).exec(s), n = m && findNote({ query: m[1] }); return n && n.score > 0.8 ? { args: { id: n.o.id }, score: 0.92 } : null; },
    preview(a, {filing}) { return filing.preview; },
    run(a, {filing}) { return filing.apply(); } },
  { name: 'read_note', redactLog:true, title: '讀筆記', perm: 'read', keywords: '內容 全文 看筆記', desc: '讀一篇筆記的全文（Markdown）。', params: O(TARGET), async run(a, ctx) {
    const o = await pickForRead(a, ctx);
    checkRead(o, ctx);
    return { message: toMd(o, ctx).slice(0, 12000), ids: [o.id], data: brief(o, ctx) };
  } },
  { name: 'list_notes', redactLog:true, title: '找筆記', perm: 'read', keywords: '有哪些筆記 最近的筆記 哪一篇', desc: '列出筆記。可以用關鍵字、資料夾、標籤、更新日期縮小範圍。日期依本機時區，包含起訖兩天。', params: O({ query: S('關鍵字'), folder: S('資料夾'), tag: S('標籤'), days: { type: 'integer', minimum:1, title: '最近幾天改過的' }, from: S('更新日期從 YYYY-MM-DD'), to: S('到 YYYY-MM-DD'), limit: { type: 'integer', minimum:1, maximum:100, title: '最多幾篇', default: 20 } }),
    match(text, ctx) { const q = noteQuestion(text, ctx); return q ? { args:q.args, score:0.9 } : null; },
    async run({ query, folder, tag, days, from, to, limit = 20 }, ctx) {
      if (from && !isDate(from) || to && !isDate(to) || from && to && from > to) throw Error('請確認起訖日期');
      const f = folder && findFolder(folder, { allow:o => readable(o, ctx) }), tz = localTz();
      const since = from ? Date.parse(zonedToISO(from,'00:00',tz)) : days ? Date.now() - days * 864e5 : -Infinity;
      const until = to ? Date.parse(zonedToISO(addDays(to,1),'00:00',tz)) : Infinity;
      const recent = t => !from && !to && !days || t >= since && t < until;
      if (folder && !readable(f, ctx)) throw Error('找不到可以讀取的資料夾');
      const ok = n => readable(n, ctx) && !n.archived && (!f || isUnder(n.folderId, f.id))
        && (!tag || n.tags?.includes(tag.replace(/^#/, ''))) && recent(Date.parse(n.updatedAt));
      const list = query
        ? (await search(query, { kinds: ['note'], limit, filter: ok })).map(r => r.object).filter(n => store.peek(n.id) === n && ok(n))
        : store.all('note').filter(ok).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
      ctx?.signal?.throwIfAborted?.();
      const cut = list.slice(0, limit), lines = cut.slice(0, 12).map(n => `- [${nameOf(n)}](#/notes/${n.id})${n.excerpt ? '：' + n.excerpt.slice(0, 40) : ''}`);
      const message = !cut.length ? '沒有找到筆記' : `找到 ${list.length} 篇：\n${lines.join('\n')}${list.length > lines.length ? '\n…還有 ' + (list.length - lines.length) + ' 篇' : ''}`;
      return { message, ids: cut.map(n => n.id), data: cut.map(n => brief(n,ctx)) };
    } },
  { name: 'open_daily_note', title: '打開每日筆記', perm: 'create', keywords: '今天的筆記 每日筆記 日誌 昨天的筆記', desc: '打開某一天的每日筆記，沒有就開一篇。text 有給就直接寫進去。', params: O({ date: S('哪一天', { default: '' }), text: S('要寫進去的內容') }),
    match(text) { const args = dailyNote(text.trim()); return args ? { args, score: 0.94 } : null; },
    async run({date,text},ctx) {
      const blocks = text ? read(text).blocks : [];
      if (text && !blocks.length) blocks.push(newBlock('paragraph', {content:text}));
      return useDaily(await day(date),blocks,ctx);
    } },
  { name: 'summarize_note', redactLog:true, title: '整理筆記重點', perm: 'read', keywords: '摘要 重點 總結 濃縮', desc: '整理一篇筆記的重點。', params: O({ ...TARGET, count: { type: 'integer', title: '幾點', default: 5 } }),
    match(text) { const m = new RegExp(`^(?:請|幫我)?(?:整理|摘要|總結|濃縮)(?:一下)?\\s*${NAMED}(?:這篇|的?筆記)?(?:的?重點|的?內容)?[。.]?$`).exec(text.trim()), n = m && findNote({ query: m[1] }); return n && n.score > 0.8 ? { args: { id: n.o.id }, score: 0.92 } : null; },
    async run(a, ctx) {
      const o = await pickForRead(a, ctx), {summaryOf} = await import('./think.mjs');
      checkRead(o, ctx);
      const r = await summaryOf(textOf(o), { title:nameOf(o), count:a.count || 5, signal:ctx?.signal, local:ctx?.local });
      checkRead(o, ctx);
      if (!r.points.length) throw Error('內容太短，沒有可以整理的');
      return { message: `「${nameOf(o)}」的重點：\n${r.points.map(p => '- ' + p).join('\n')}`, ids:[o.id], data:r.points };
    } },
  { name: 'delete_note', title: '刪除筆記', perm: 'delete', desc: '把筆記移到垃圾桶（30 天內救得回來）。', params: O({ ...TARGET, ids: L('好幾篇的編號') }), bulk: (a) => a.ids?.length || 1, preview(a, {list}) { return { text:'會移到垃圾桶', items:list.map(o => o.id) }; },
    match(text) { const m = new RegExp(`^(?:請|幫我)?(?:刪除|刪掉|丟掉)\\s*(?:筆記)?\\s*${NAMED}(?:這篇|的?筆記)?[。.]?$`).exec(text.trim()), n = m && findNote({ query: m[1] }); return n && n.score > 0.8 ? { args: { id: n.o.id }, score: 0.9 } : null; }, run(a, {list:l}) { store.remove(l.map((o) => o.id), { label: l.length > 1 ? `刪除 ${l.length} 篇筆記` : `刪除「${nameOf(l[0])}」` }); return { message: l.length > 1 ? `${l.length} 篇已移到垃圾桶` : `「${nameOf(l[0])}」已移到垃圾桶` }; } },
  { name: 'merge_notes', title: '合併筆記', perm: 'update', always:true, desc: '把好幾篇筆記照順序接成一篇，原本的移到垃圾桶。', params: O({ ids: L('筆記編號，照要接的順序'), title: S('合併後的標題') }, ['ids']), bulk: (a) => a.ids?.length || 1, preview: (a) => ({ text: '會接成一篇，原本的移到垃圾桶：', items: a.ids }), run({ ids, title }, {allow}) { const n = mergeNotes(ids, title, allow); if (!n) throw new Error('無法合併這批筆記，原稿已保留'); return { message: `合成「${nameOf(n)}」`, ids: [n.id], open: '#/notes/' + n.id }; } },
  { name: 'list_folders', redactLog:true, title: '看筆記資料夾', perm: 'read', desc: '列出所有筆記資料夾和各有幾篇。', params: O({}),
    run(_, ctx) {
      const count = new Map();
      for (const n of store.all('note', { archived: false })) {
        if (n.folderId && readable(n, ctx)) count.set(n.folderId, (count.get(n.folderId) || 0) + 1);
      }
      const l = folders.value.list.filter(({f}) => readable(f,ctx));
      return {
        message: l.length ? l.map(({ f, depth }) => `${'  '.repeat(depth)}- ${titleOf(f)}（${count.get(f.id) || 0}）`).join('\n') : '還沒有資料夾',
        data: l.map(({ f }) => ({ id:f.id, 名稱:pathOf(f.id,ctx), 篇數:count.get(f.id) || 0 }))
      };
    } },
  { name: 'export_note', redactLog:true, title: '匯出筆記', perm: 'read', keywords: '下載 存檔 word pdf 列印', desc: '把筆記存成檔案。', params: O({ ...TARGET, format: S('格式', { enum: ['pdf', 'docx', 'html', 'md', 'txt'], default: 'docx' }) }), async run(a,ctx) { const o = await pickForRead(a,ctx), { exportNotes } = await import('./files.mjs'); checkRead(o,ctx); await exportNotes([o.id], a.format || 'docx'); return { message: `「${nameOf(o)}」存好了`, ids: [o.id] }; } }
].map(t => protectChanges(t, pick));
const titleIf = (id) => { const o = id && store.peek(id); return o ? titleOf(o) : ''; };

const FORM = { heading: '標題', bullet: '清單', numbered: '編號清單', checkbox: '勾選清單', quote: '引用', paragraph: '一般文字' };
async function diffView(o, next) {
  const { diffBlocks } = await import('../../text/diff.mjs'), d = diffBlocks(o.blocks, next).filter((x) => !['same', 'move'].includes(x.op)), t = (b) => (b ? blocksToText([b]).slice(0, 200) || '（空白行）' : '');
  const line = (x) => { const form = x.a && x.b && x.a.type !== x.b.type && FORM[x.b.type], from = t(x.a), to = t(x.b); return { title: x.op === 'add' ? '新增' : x.op === 'del' ? '刪掉' : form ? `改成${form}` : '改寫', from: from === to ? '' : from, to }; };
  return d.length ? { text: `「${nameOf(o)}」會改 ${d.length} 處`, changes: d.slice(0, 12).map(line) } : '沒有要改的地方';
}
function change(o, a) {
  if (a.find) { let n = 0; const swap = (v) => (typeof v === 'string' ? (v.includes(a.find) ? (n++, v.split(a.find).join(a.replace || '')) : v) : v), run = (l) => l.map((b) => ({ ...b, content: swap(b.content), ...(b.caption ? { caption: swap(b.caption) } : {}), ...(b.rows ? { rows: b.rows.map((r) => r.map(swap)) } : {}), ...(b.cols ? { cols: b.cols.map((c) => ({ ...c, blocks: run(c.blocks) })) } : {}) })), out = run(o.blocks); if (!n) throw new Error(`「${nameOf(o)}」裡沒有「${a.find}」`); return out; }
  if (a.markdown == null) throw new Error('沒有說要改成什麼'); return keepIds(o.blocks, read(a.markdown).blocks);
}
