import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { noteTools } from './tools.mjs';
import { daily, makeNote, keepFresh } from './data.mjs';

const W = (id, title, desc, icon, sizes) => ({ id: 'notes.' + id, title, desc, icon, sizes, load: () => import('./widgets.mjs').then((m) => m[id]) });
export default defineModule({
  id: 'notes', name: '筆記', en: 'Notes', icon: 'note', tint: 'taro', group: 'core', order: 5, base: import.meta.url, desc: '十八種筆記、雙向連結、模板', keywords: '文件 文檔 markdown',
  tools: noteTools,
  commands: [
    { id: 'notes.new', title: '寫一篇筆記', icon: 'pen-line', keywords: '新筆記 空白 note', keys: 'alt+shift+n', run: () => go('#/notes/' + keepFresh(makeNote()).id) },
    { id: 'notes.today', title: '今天的每日筆記', icon: 'calendar-days', keywords: '日記 日誌 daily', keys: 'alt+d', run: () => go('#/notes/' + daily(undefined, { create: true }).id) },
    { id: 'notes.import', title: '匯入筆記', icon: 'file-up', keywords: 'obsidian notion markdown word 搬家', run: async () => (await import('./files.mjs')).openImport() }
  ],
  quick: [{ id: 'note', title: '筆記', act: '寫筆記', icon: 'note', tint: 'taro', order: 3, tool: 'create_note', plain: true, files: true, verb: '存成筆記', run: () => go('#/notes/' + keepFresh(makeNote()).id), args: (t, { files }) => ({ title: t.split('\n')[0].trim().slice(0, 60), markdown: t.split('\n').slice(1).join('\n').trim(), files }) }],
  widgets: [W('daily', '今天寫幾句', '直接寫進今天的每日筆記', 'calendar-days', ['m', 's', 'l']), W('pick', '一篇筆記', '把常看的一篇放在今日', 'pin', ['m', 's', 'l'])],
  settings: [{ id: 'notes', cat: 'ui', page: true, title: '筆記', note: '字級、寬度、每日筆記', icon: 'note', order: 23, load: () => import('./settings.mjs') }]
});
