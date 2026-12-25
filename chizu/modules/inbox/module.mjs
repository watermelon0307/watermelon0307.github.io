import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { inboxTools } from './tools.mjs';
export default defineModule({
  id: 'inbox', name: '收件箱', en: 'Inbox', icon: 'tray', tint: 'caramel', group: 'core', order: 2, base: import.meta.url, desc: '想到什麼先丟進來，晚一點再整理', keywords: '收集 腦袋清空 靈感',
  tools: inboxTools,
  acts: ({ one }) => (one?.kind === 'inbox' ? [{ label: '變成待辦', icon: 'check-circle', tool: 'sort_inbox', args: { id: one.id, to: 'task' } }, { label: '存成筆記', icon: 'note', tool: 'sort_inbox', args: { id: one.id, to: 'note' } }] : [{ label: '照建議整理', icon: 'list-checks', tool: 'sort_inbox', args: { all: true } }, { label: '一則一則整理', icon: 'layers', run: () => go('#/inbox/sort') }]),
  commands: [
    { id: 'inbox.sort', title: '一則一則整理收件箱', icon: 'layers', keywords: '清空 分類', run: () => go('#/inbox/sort') },
    { id: 'inbox.batch', title: '收件箱照建議整理', icon: 'list-checks', keywords: '一次整理 全部', run: async () => { const [d, { openBatch }, { toast }] = await Promise.all([import('./data.mjs'), import('./batch.mjs'), import('../../core/ui.mjs')]); if (d.fresh.peek().length) openBatch(); else toast('收件箱都整理好了'); } }
  ],
  quick: [{ id: 'inbox', title: '收件箱', icon: 'tray', tint: 'caramel', order: -1, tool: 'add_inbox', typed: true, plain: true, files: true, verb: '放進收件箱', args: (text, { files }) => ({ text, files }) }],
  widgets: [{ id: 'inbox.next', title: '整理一則', desc: '一次一則，看一眼就決定', icon: 'layers', sizes: ['s', 'm'], load: () => import('./widgets.mjs').then((m) => m.next) }],
  badge: () => store.where('inbox', (o) => o.state === 'new', { archived: false }).length,
  async onBoot() {
    const [d, { addReminders }] = await Promise.all([import('./data.mjs'), import('../../core/remind.mjs')]);
    d.wake(); setInterval(d.wake, 30000);
    addReminders('inbox', () => store.where('inbox', (o) => (o.state === 'later' || o.state === 'new') && o.remindAt, { archived: false }).map((o) => ({ key: `inbox:${o.id}:${o.remindAt}`, at: Date.parse(o.remindAt), title: d.headOf(o), body: '你說晚點再看的', icon: 'inbox', tone: 'caramel', open: '#/inbox/' + o.id, actions: [{ id: 'later', label: '明天再說', run: () => d.snooze([o.id], d.laterItems().find((x) => x.label === '明天早上').at) }] })));
  }
});
