// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { store } from '../../core/store.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), logic = () => import('./sort.mjs'), dump = () => import('./dump.mjs'), heard = () => import('./say.mjs');
const fresh = () => store.where('inbox', (o) => o.state === 'new' && !(o.remindAt && Date.parse(o.remindAt) > Date.now()), { archived: false });
const find = (id) => { const o = store.peek(id); if (!o || o.kind !== 'inbox' || o.deletedAt) throw new Error('收件箱裡找不到這一則'); return o; };
async function rowsOf(a) {
  const { propose, waiting } = await logic(), base = (await propose(a.items?.length ? a.items.map((x) => find(x.id)) : waiting())).rows; if (!a.items?.length) return base;
  return base.map((r, i) => { const x = a.items[i], same = r.plan.drafts?.filter((d) => d.kind === x.to) || []; return { ...r, plan: { ...r.plan, to: x.to === 'event' && !same.length ? r.plan.to : x.to, title: x.title || r.plan.title, drafts: same.slice(0, 1).map((d) => ({ ...d, data: { ...d.data, title: x.title || d.data.title } })) } }; });
}

export const tools = [
  { name: 'add_inbox', title: '放進收件箱', core: true, perm: 'create', icon: 'tray', keywords: '先記著 靈感 收集 之後再整理', desc: '把還沒想好怎麼分類的文字、網址、圖片或檔案先放進收件箱。已經知道是待辦、日程或筆記時，直接用對應的工具，不要用這個。',
    params: { type: 'object', properties: { text: S('內容'), title: S('標題（通常不用填）'), url: S('網址'), tags: { type: 'array', items: { type: 'string' }, title: '標籤' } } }, brief: (a) => String(a.text || a.url || a.title || '').slice(0, 60),
    match: async (t) => (await heard()).toInbox(t),
    async run(a, ctx) { const { makeItem } = await logic(), it = makeItem({ ...a, from: a.from || (ctx?.source === 'ai' ? 'ai' : ctx?.source === 'flow' ? 'flow' : 'manual') }); if (!it.title && !it.content && !it.url && !it.files.length) throw new Error('沒有內容可以放'); const o = store.create('inbox', it, { label: '放進收件箱' }); return { message: '已放進收件箱', ids: [o.id], open: '#/inbox/' + o.id }; } },
  { name: 'list_inbox', title: '看收件箱', perm: 'read', icon: 'tray', desc: '列出收件箱裡還沒整理的內容。', params: { type: 'object', properties: { limit: { type: 'integer', title: '幾則', minimum: 1, maximum: 60, default: 20 } } },
    match: (t) => (/^(?:看|打開|列出)?(?:一下)?收件箱(?:有什麼|裡有什麼|還有什麼|還有幾則)?[？?。]?$/.test(t.trim()) ? { args: {}, score: 0.8 } : null),
    async run({ limit = 20 }) { const { waiting, textOf, suggest, briefOf } = await logic(), l = waiting(); return { message: l.length ? `收件箱還有 ${l.length} 則` : '收件箱是空的', ids: l.slice(0, 5).map((o) => o.id), open: '#/inbox', data: await Promise.all(l.slice(0, limit).map(async (o) => ({ id: o.id, 內容: textOf(o).slice(0, 300) || undefined, 網址: o.url || undefined, 附件: o.files?.length || undefined, 收到: o.createdAt.slice(0, 16), 看起來像: briefOf(await suggest(o)) }))) }; } },
  { name: 'sort_inbox', title: '整理收件箱', perm: 'update', icon: 'magic-wand', keywords: '清空 整理 歸類', desc: '把收件箱裡的內容變成待辦、日程或筆記。不填 items 就照內容自動判斷全部；items 可以指定某幾則要變成什麼。', params: { type: 'object', properties: { items: { type: 'array', title: '指定的項目', items: { type: 'object', required: ['id', 'to'], properties: { id: S('收件的編號'), to: S('變成什麼', { enum: ['task', 'event', 'note', 'drop'] }), title: S('標題') } } } } },
    match: (t) => (/(?:整理|清空|清理|歸類).{0,4}收件箱|收件箱.{0,4}(?:整理|清一清|清空)/.test(t) && !/每(?:天|日|晚|週|周|個?月|隔)/.test(t) ? { args: {}, score: 0.92 } : null), bulk: (a) => a.items?.length || fresh().length,
    async preview(a) { const rows = await rowsOf(a), { briefOf, headOf } = await logic(); return rows.slice(0, 30).map((r) => ({ title: headOf(r.item).slice(0, 40), before: '收件箱', after: briefOf(r.plan) || '筆記' })); },
    async run(a) { const rows = await rowsOf(a); if (!rows.length) return { message: '收件箱已經是空的', open: '#/inbox' }; const { applyAll } = await logic(), r = await applyAll(rows); return { message: r.message, data: r.count, open: '#/inbox', undo: r.undo && (() => store.undoStep(r.undo)) }; } },
  { name: 'inbox_duplicates', title: '收件箱重複的內容', perm: 'update', icon: 'copy', keywords: '重複 一樣 合併', desc: '找出收件箱裡重複或很像的內容。merge 才會真的合併：每一組留最早的一則，其他的標籤、附件和多出來的字併過去。', params: { type: 'object', properties: { merge: { type: 'boolean', title: '合併', description: '真的合併；不給就只是找出來看' } } },
    brief: (a) => (a.merge ? '合併收件箱裡重複的內容' : '找收件箱裡重複的內容'), dry: (a) => !a.merge, match: async (t) => (await heard()).sameOnes(t),
    async preview() { const { sameGroups, headOf } = await logic(); return (await sameGroups()).map((g) => ({ title: headOf(g[0]).slice(0, 40), from: `${g.length} 則`, to: '合成 1 則' })); },
    async run({ merge }) {
      const { sameGroups, mergeGroups, headOf } = await logic(), groups = await sameGroups(); if (!groups.length) return { message: '收件箱裡沒有重複的內容。', open: '#/inbox' };
      if (merge) return { message: `合併了 ${mergeGroups(groups)} 組，每一組留最早的那一則。`, open: '#/inbox' };
      return { message: `收件箱裡有 ${groups.length} 組重複的：\n${groups.slice(0, 10).map((g) => `- 「${headOf(g[0]).slice(0, 40)}」有 ${g.length} 則`).join('\n')}\n\n說「合併收件箱重複的」就會每一組各留一則。`, ids: groups.flat().slice(0, 10).map((o) => o.id), open: '#/inbox', data: groups.map((g) => g.map((o) => ({ id: o.id, 內容: headOf(o) }))) };
    } },
  // 拆出來的每一件會去不同的地方，所以一定先列給人看，點頭了才收
  { name: 'brain_dump', title: '腦袋清空', perm: 'create', always: true, icon: 'brain', keywords: '拆開 零碎 一大段 倒出來', desc: '使用者一次說了很多零碎的事時，拆成一件一件：認得出來的變成待辦、日程、購物清單、記帳，其他放進收件箱。', params: { type: 'object', properties: { text: S('整段內容', { description: '使用者說的那些事，照原話。沒有說是哪些事就不給，會打開讓他自己寫的那一頁' }) } }, bulk: () => 1, dry: (a) => !a.text?.trim(), brief: () => '把腦袋裡的事拆開收好', match: async (t) => (await heard()).dumped(t),
    async preview({ text }) { const [{ dumpRows }, { briefOf, headOf }] = await Promise.all([dump(), logic()]), rows = await dumpRows(text); return { text: `拆成 ${rows.length} 件：`, changes: rows.map(({ item, plan }) => ({ title: plan.drafts?.[0]?.data.title && plan.drafts.length === 1 && !plan.to.startsWith('tool:') ? plan.drafts[0].data.title : headOf(item), to: plan.to === 'keep' ? '收件箱' : briefOf(plan) })) }; },
    async run({ text }) { if (!text?.trim()) return { message: '想到什麼就寫什麼，一行一件，寫完我再一起拆開。', open: '#/inbox/dump' }; const { dumpRows, saveDump } = await dump(), r = await saveDump(await dumpRows(text)); return { message: r.message, data: r.count, open: '#/inbox', undo: r.undo && (() => store.undoStep(r.undo)) }; } }
];
