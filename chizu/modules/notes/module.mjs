import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import own from './tools.mjs';
import ai from './ai/tools.mjs';
import types from './types/tools.mjs';
import templates from './templates/tools.mjs';
import share from './share/tools.mjs';

const write = () => import('./start.mjs').then((m) => m.startWriting()), acts = () => import('./acts.mjs');
export default defineModule({
  id: 'notes', name: '筆記', en: 'Notes', icon: 'note', tint: 'taro', group: 'core', order: 5, base: import.meta.url, desc: '十八種筆記、雙向連結、模板', keywords: '文件 文檔 markdown 記事 資料夾 標籤',
  tools: [...own, ...ai, ...types, ...templates, ...share],
  templates: () => import('./templates/list.mjs').then((m) => m.noteTemplates),
  commands: [
    { id: 'notes.new', title: '寫一則筆記', icon: 'square-pen', keywords: '新增 空白 記下 new note', keys: ['mod+n', 'alt+shift+n'], run: write },
    { id: 'notes.form', title: '建立新筆記', icon: 'notebook-pen', keywords: '表單 類型 手寫 清單 便利貼', run: () => go('#/notes/new') },
    { id: 'notes.daily', title: '今天的每日筆記', icon: 'calendar-days', keywords: '日記 daily 今日', keys: 'alt+shift+d', run: () => go('#/notes/daily') },
    { id: 'notes.random', title: '隨機打開一則筆記', icon: 'dices', keywords: 'random 抽', run: () => go('#/notes/random') },
    { id: 'notes.paste', title: '把剪貼簿存成筆記', icon: 'clipboard-paste', keywords: '貼上 paste', run: () => acts().then((m) => m.fromClipboard()) },
    { id: 'notes.import', title: '匯入檔案成筆記', icon: 'file-up', keywords: 'markdown word docx 網頁 html import', run: () => acts().then((m) => m.askImport({})) },
    { id: 'notes.dupes', title: '找重複的筆記', icon: 'copy', keywords: '去重 整理 duplicate', run: () => import('./list/dupes.mjs').then((m) => m.openDupes()) }
  ]
});
