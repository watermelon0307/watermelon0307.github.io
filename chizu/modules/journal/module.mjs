import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { journalTools } from './tools.mjs';

export default defineModule({
  id: 'journal', name: '手帳', en: 'Journal', icon: 'notebook', tint: 'strawberry', group: 'core', order: 10, base: import.meta.url, desc: '紙張、貼紙、拼貼與每日日記', keywords: '日記 手帳 bullet',
  tools: journalTools,
  commands: [{ id: 'journal.today', title: '寫今天的手帳', icon: 'notebook', keywords: '日記 心情 貼紙 拼貼', run: () => go('#/journal') }],
  quick: [{ id: 'journal', title: '手帳', act: '寫手帳', icon: 'notebook', tint: 'strawberry', order: 4, tool: 'write_journal', plain: true, verb: '寫進手帳', run: ({ date }) => go('#/journal' + (date ? '/' + date : '')), args: (text, { date }) => ({ text, ...(date && { date }) }) }],
  widgets: [{ id: 'journal.page', title: '手帳', desc: '昨天和今天的那一頁', icon: 'notebook', sizes: ['s', 'm', 'l'], load: () => { for (const f of ['./style.css', '../../fonts/iansui.css']) loadCSS(new URL(f, import.meta.url).href); return import('./widgets.mjs').then((m) => m.page); } }]
});
