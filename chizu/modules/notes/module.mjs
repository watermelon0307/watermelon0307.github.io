import { defineModule, titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { noteTools } from './tools.mjs';
import { daily, makeNote, keepFresh } from './data.mjs';
import { host, memoTools } from './memo.mjs';

const W = (id, title, desc, icon, sizes) => ({ id: 'notes.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]) });
export default defineModule({
  id: 'notes', name: '筆記', en: 'Notes', icon: 'note', tint: 'taro', group: 'core', order: 5, base: import.meta.url, desc: '十八種筆記、雙向連結、模板', keywords: '文件 文檔 markdown',
  tools: host() ? [...noteTools, ...memoTools] : noteTools,
  acts: ({ one }) => (one?.kind === 'note' ? [
    { label: '摘要', icon: 'text-quote', tool: 'summarize_note', args: { id: one.id } }, { label: '排版', icon: 'align-left', tool: 'tidy_note', args: { id: one.id } }, { label: '整理', icon: 'folder-input', tool: 'file_note', args: { id: one.id } },
    { label: '找出待辦', icon: 'list-checks', run: async () => (await import('./think.mjs')).thinkJobs.todos(one) }, { label: '改得更順', icon: 'wand-sparkles', say: `把「${titleOf(one)}」改得更順一點`, model: true }
  ] : [{ label: '最近寫了什麼', icon: 'history', tool: 'list_notes', args: { days: 7 } }, { label: '整理沒歸類的', icon: 'folder-input', tool: 'file_note', args: { loose: true } }, { label: '寫今天的筆記', icon: 'calendar-days', run: () => go('#/notes/' + daily(undefined, { create: true }).id) }]),
  commands: [
    { id: 'notes.new', title: '寫一篇筆記', icon: 'pen-line', keywords: '新筆記 空白 note', keys: 'alt+shift+n', run: () => go('#/notes/' + keepFresh(makeNote()).id) },
    { id: 'notes.today', title: '今天的每日筆記', icon: 'calendar-days', keywords: '日記 日誌 daily', keys: 'alt+d', run: () => go('#/notes/' + daily(undefined, { create: true }).id) },
    { id: 'notes.exchange',title:'筆記對照',icon:'arrow-left-right',keywords:'同步 目錄 Obsidian Markdown WebDAV Memos Flomo',run:()=>go('#/agents/exchange') },
    { id: 'notes.import', title: '匯入筆記', icon: 'file-up', keywords: 'obsidian notion markdown word 搬家', run: async () => (await import('./files.mjs')).openImport() },
    { id: 'notes.memo', title: '備忘錄', icon: 'notepad', keywords: '備忘 memo 便條', run: () => go('#/notes?view=memo') }
  ],
  quick: [{ id: 'note', title: '筆記', act: '寫筆記', icon: 'note', tint: 'taro', order: 3, tool: 'create_note', plain: true, files: true, verb: '存成筆記', run: () => go('#/notes/' + keepFresh(makeNote()).id), args: (t, { files }) => {
    const [first, ...body] = t.split('\n');
    // 過長的第一行是內文，不能截成標題後丟掉剩下的字。
    return first.trim().length > 60
      ? { title: '', markdown: t, files }
      : { title: first.trim(), markdown: body.join('\n'), files };
  } }],
  widgets: [W('daily', '今天寫幾句', '直接寫進今天的每日筆記', 'calendar-days', ['m', 's', 'l']), W('pick', '一篇筆記', '把常看的一篇放在今日', 'pin', ['m', 's', 'l'])],
  settings: [{ id: 'notes', cat: 'ui', page: true, title: '筆記', note: '字級、寬度、每日筆記', icon: 'note', order: 23, load: () => import('./settings.mjs') }]
});
