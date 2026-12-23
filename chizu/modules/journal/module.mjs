import { defineModule } from '../../core/registry.mjs';

defineModule({
  id: 'journal', name: '手帳', en: 'Journal', icon: 'notebook', tint: 'strawberry', group: 'core', order: 10, base: import.meta.url,
  desc: '紙張、貼紙、拼貼與每日日記', keywords: '日記 手帳 bullet 拼貼 貼紙 紙膠帶 年度報告 journal diary',
  kinds: [
    { kind: 'jbook', name: '手帳本', icon: 'book-heart', color: 'strawberry', linkable: false, recent: false, route: (o) => '#/journal/book/' + o.id, defaults: { title: '', style: 'cream', cover: {}, lock: false, order: 0 } },
    { kind: 'jtemplate', name: '手帳模板', icon: 'layout-template', linkable: false, recent: false, route: () => '#/journal', defaults: { title: '', style: 'cream', paper: 'ivory', use: 'note', elements: [] } }
  ]
});
