import { defineModule } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const T = () => import('./tools.mjs');
defineModule({
  id: 'journal', name: '手帳', en: 'Journal', icon: 'notebook', tint: 'strawberry', group: 'core', order: 10, base: import.meta.url,
  desc: '紙張、貼紙、拼貼與每日日記', keywords: '日記 手帳 bullet 拼貼 貼紙 紙膠帶 年度報告 journal diary',
  kinds: [
    { kind: 'jbook', name: '手帳本', icon: 'book-heart', color: 'strawberry', linkable: false, recent: false, route: (o) => '#/journal/book/' + o.id, defaults: { title: '', style: 'cream', cover: {}, lock: false, order: 0 } },
    { kind: 'jtemplate', name: '手帳模板', icon: 'layout-template', linkable: false, recent: false, route: () => '#/journal', defaults: { title: '', style: 'cream', paper: 'ivory', use: 'note', elements: [] } }
  ],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'journal.today', title: '寫今天的手帳', icon: 'notebook-pen', keywords: '日記 手帳 寫 journal', run: () => go('#/journal') },
    { id: 'journal.shelf', title: '手帳書架', icon: 'book-heart', keywords: '手帳本 書架 封面', run: () => go('#/journal/shelf') },
    { id: 'journal.report', title: '年度小冊', icon: 'book-heart', keywords: '年度報告 一年回顧 年終', run: () => go('#/journal/report/' + new Date().getFullYear()) }
  ],
  widgets: [
    { id: 'journal.today', title: '今天的一頁', desc: '今天的手帳，和一句可以寫的', icon: 'notebook', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.TodayPage) },
    { id: 'journal.past', title: '去年的今天', desc: '往年的這一天寫了什麼', icon: 'history', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.LastYear) }
  ],
  settings: [{ id: 'journal', title: '手帳', icon: 'notebook', order: 20, load: () => import('./settings.mjs') }],
  templates: () => import('./templates.mjs').then((m) => m.list),
  samples: { load: () => import('./samples.mjs').then((m) => m.load()) },
  onBoot() { addReminders('journal', async (range) => (settings.peek('journal.remind', {}).on ? (await T()).reminders(range) : [])); }
});
