// 工具的登記：第一個畫面出來之後才載入（DEV.md「開機要輕」）。
import { store } from '../../core/store.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), logic = () => import('./sort.mjs');
const fresh = () => store.where('inbox', (o) => o.state === 'new' && !(o.remindAt && Date.parse(o.remindAt) > Date.now()), { archived: false });
const find = (id) => { const o = store.peek(id); if (!o || o.kind !== 'inbox' || o.deletedAt) throw new Error('收件箱裡找不到這一則'); return o; };
async function rowsOf(a) {
  const { propose, waiting } = await logic(), base = (await propose(a.items?.length ? a.items.map((x) => find(x.id)) : waiting())).rows; if (!a.items?.length) return base;
  return base.map((r, i) => { const x = a.items[i], same = r.plan.drafts?.filter((d) => d.kind === x.to) || []; return { ...r, plan: { ...r.plan, to: x.to === 'event' && !same.length ? r.plan.to : x.to, title: x.title || r.plan.title, drafts: same.slice(0, 1).map((d) => ({ ...d, data: { ...d.data, title: x.title || d.data.title } })) } }; });
}

export const tools = [
  { name: 'add_inbox', title: '放進收件箱', core: true, perm: 'create', icon: 'tray', keywords: '先記著 靈感 收集 之後再整理', desc: '把還沒想好怎麼分類的文字、網址、圖片或檔案先放進收件箱。已經知道是待辦、日程或筆記時，直接用對應的工具，不要用這個。',
    params: { type: 'object', properties: { text: S('內容'), title: S('標題（通常不用填）'), url: S('網址'), tags: { type: 'array', items: { type: 'string' }, title: '標籤' } } }, brief: (a) => String(a.text || a.url || a.title || '').slice(0, 60),
    match: async (t) => { const m = /^(?:先|幫我先|請先|幫我)?(?:記著|記一下|記下來?|存著|丟進?收件箱|放進?收件箱|收進收件箱)[：:，,\s]*([\s\S]+)$/.exec(t.trim()); if (m) return { args: { text: m[1].trim() }, score: 0.72 }; const a = (await import('../../ai/aim.mjs')).aimOf(t); return a?.kind === 'note' ? { args: { text: a.what }, score: 0.7 } : null; },
    async run(a, ctx) { const { makeItem } = await logic(), it = makeItem({ ...a, from: a.from || (ctx?.source === 'ai' ? 'ai' : ctx?.source === 'flow' ? 'flow' : 'manual') }); if (!it.title && !it.content && !it.url && !it.files.length) throw new Error('沒有內容可以放'); const o = store.create('inbox', it, { label: '放進收件箱' }); return { message: '已放進收件箱', ids: [o.id], open: '#/inbox/' + o.id }; } },
  { name: 'list_inbox', title: '看收件箱', perm: 'read', icon: 'tray', desc: '列出收件箱裡還沒整理的內容。', params: { type: 'object', properties: { limit: { type: 'integer', title: '幾則', minimum: 1, maximum: 60, default: 20 } } },
    match: (t) => (/^(?:看|打開|列出)?(?:一下)?收件箱(?:有什麼|裡有什麼|還有什麼|還有幾則)?[？?。]?$/.test(t.trim()) ? { args: {}, score: 0.8 } : null),
    async run({ limit = 20 }) { const { waiting, textOf, suggest, briefOf } = await logic(), l = waiting(); return { message: l.length ? `收件箱還有 ${l.length} 則` : '收件箱是空的', ids: l.slice(0, 5).map((o) => o.id), open: '#/inbox', data: await Promise.all(l.slice(0, limit).map(async (o) => ({ id: o.id, 內容: textOf(o).slice(0, 300) || undefined, 網址: o.url || undefined, 附件: o.files?.length || undefined, 收到: o.createdAt.slice(0, 16), 看起來像: briefOf(await suggest(o)) }))) }; } },
  { name: 'sort_inbox', title: '整理收件箱', perm: 'update', icon: 'magic-wand', keywords: '清空 整理 歸類', desc: '把收件箱裡的內容變成待辦、日程或筆記。不填 items 就照內容自動判斷全部；items 可以指定某幾則要變成什麼。', params: { type: 'object', properties: { items: { type: 'array', title: '指定的項目', items: { type: 'object', required: ['id', 'to'], properties: { id: S('收件的編號'), to: S('變成什麼', { enum: ['task', 'event', 'note', 'drop'] }), title: S('標題') } } } } },
    match: (t) => (/(?:整理|清空|清理|歸類).{0,4}收件箱|收件箱.{0,4}(?:整理|清一清|清空)/.test(t) && !/每(?:天|日|晚|週|周|個?月|隔)/.test(t) ? { args: {}, score: 0.92 } : null), bulk: (a) => a.items?.length || fresh().length,
    async preview(a) { const rows = await rowsOf(a), { briefOf, headOf } = await logic(); return rows.slice(0, 30).map((r) => ({ title: headOf(r.item).slice(0, 40), before: '收件箱', after: briefOf(r.plan) || '筆記' })); },
    async run(a) { const rows = await rowsOf(a); if (!rows.length) return { message: '收件箱已經是空的', open: '#/inbox' }; const { applyAll } = await logic(), r = await applyAll(rows); return { message: r.message, data: r.count, open: '#/inbox', undo: r.undo && (() => store.undoStep(r.undo)) }; } },
  { name: 'brain_dump', title: '拆開一段零碎的想法', perm: 'create', icon: 'brain', keywords: '腦袋清空 拆開 一大段', desc: '使用者一次說了很多零碎的事時，拆成一件一件：認得出來的變成待辦與日程，其他放進收件箱。', params: { type: 'object', required: ['text'], properties: { text: S('整段內容') } }, bulk: () => 1,
    async run({ text }) { const { dumpRows, saveDump } = await logic(), r = await saveDump(await dumpRows(text)); return { message: r.message, open: '#/inbox', undo: r.undo && (() => store.undoStep(r.undo)) }; } }
];
