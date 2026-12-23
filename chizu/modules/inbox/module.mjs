import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { ymd, addDays, atISO } from '../../core/time.mjs';
import { go } from '../../core/router.mjs';

const S = (title, extra) => ({ type: 'string', title, ...extra }), logic = () => import('./sort.mjs');
const fresh = () => store.where('inbox', (o) => o.state === 'new' && !(o.remindAt && Date.parse(o.remindAt) > Date.now()), { archived: false });
const find = (id) => { const o = store.peek(id); if (!o || o.kind !== 'inbox' || o.deletedAt) throw new Error('收件箱裡找不到這一則'); return o; };

export default defineModule({
  id: 'inbox', name: '收件箱', en: 'Inbox', icon: 'tray', tint: 'caramel', group: 'core', order: 2, base: import.meta.url, desc: '想到什麼先丟進來，晚一點再整理', keywords: '收集 腦袋清空 靈感',
  badge: () => fresh().length || null,
  commands: [
    { id: 'inbox.dump', title: '腦袋清空', icon: 'brain', keywords: '倒出來 整理思緒 brain dump', run: () => go('#/inbox/dump') },
    { id: 'inbox.all', title: '一次整理收件箱', icon: 'magic-wand', when: () => fresh().length > 0, run: () => go('#/inbox/all') },
    { id: 'inbox.grab', title: '收藏選取的文字', icon: 'text-cursor', keys: 'alt+s', keywords: '採集 選取', async run() { const { toast } = await import('../../core/ui.mjs'), t = String(getSelection?.() || '').trim(); if (!t) return toast('先選一段文字，再按 Alt+S'); const { runTool } = await import('../../core/registry.mjs'), r = await runTool('add_inbox', { text: t, from: 'capture' }, { source: 'user' }); toast(r.message, { undo: r.undoId, icon: 'tray' }); } }
  ],
  tools: [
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
  ],
  settings: [{ id: 'inbox', title: '收件箱', icon: 'tray', order: 14, load: () => import('./settings.mjs') }],
  samples({ create }) {
    create('inbox', { type: 'text', content: '週五前把素材整理好寄給小安', from: 'manual' }); create('inbox', { type: 'text', content: '紫色光從腳底往上亮，像水面的反光。可以用在主城晚上的傳送點。', from: 'voice', title: '' });
    create('inbox', { type: 'text', content: '買牛奶\n繳電話費\n預約牙醫', from: 'capture' }); create('inbox', { type: 'link', url: 'https://zh.wikipedia.org/wiki/乳酪', title: '乳酪 - 維基百科', from: 'web' });
  },
  onBoot() {
    // 晚點再看的，時間到了拿回來時說一聲；每天整理的提醒預設關閉，使用者自己開
    addReminders('inbox', async ({ from, to }) => {
      const out = store.where('inbox', (o) => o.state === 'new' && o.remindAt).map((o) => ({ key: `inbox:${o.id}:${o.remindAt}`, at: Date.parse(o.remindAt), title: '拿出來看看', body: (o.title || o.content || o.url || '').slice(0, 80), icon: 'tray', open: '#/inbox/' + o.id })), r = settings.peek('inbox.remind');
      if (r?.on) for (let d = ymd(new Date(from)); Date.parse(atISO(d, '00:00')) < to; d = addDays(d, 1)) { const n = fresh().length; if (n) out.push({ key: 'inbox:day:' + d, at: Date.parse(atISO(d, r.at || '21:00')), title: '整理一下收件箱', body: `還有 ${n} 則`, icon: 'tray', open: '#/inbox/all' }); }
      return out;
    });
  }
});
async function rowsOf(a) {
  const { propose, waiting } = await logic(), base = (await propose(a.items?.length ? a.items.map((x) => find(x.id)) : waiting())).rows; if (!a.items?.length) return base;
  return base.map((r, i) => { const x = a.items[i], same = r.plan.drafts?.filter((d) => d.kind === x.to) || []; return { ...r, plan: { ...r.plan, to: x.to === 'event' && !same.length ? r.plan.to : x.to, title: x.title || r.plan.title, drafts: same.slice(0, 1).map((d) => ({ ...d, data: { ...d.data, title: x.title || d.data.title } })) } }; });
}
