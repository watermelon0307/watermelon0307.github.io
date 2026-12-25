import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { addReminders } from '../../core/remind.mjs';
import { atISO } from '../../core/time.mjs';
import { stickyTools } from './tools.mjs';

const fresh = async (text = '') => { const [D, V] = await Promise.all([import('./data.mjs'), import('./view.mjs')]); V.openSticky(D.stick(text).id, { fresh: true }); };
export default defineModule({
  id: 'sticky', name: '便利貼', en: 'Sticky notes', icon: 'sticky-note', tint: 'cheese', group: 'make', order: 2, base: import.meta.url, desc: '隨手貼、分堆，也能變成待辦', keywords: '便籤 便條 便利貼牆 sticky memo',
  kinds: [{ kind: 'wall', name: '便利貼牆', icon: 'sticker', color: 'cheese', linkable: false, noSearch: true, route: (o) => (o.main ? '#/sticky' : '#/sticky/' + o.id), defaults: { main: false, order: 0, extra: null } }],
  tools: stickyTools,
  acts: ({ one }) => (one?.kind === 'sticky' ? [{ label: '變成待辦', icon: 'check-circle', tool: 'turn_sticky', args: { id: one.id, to: 'task' } }, { label: '存成筆記', icon: 'note', tool: 'turn_sticky', args: { id: one.id, to: 'note' } }] : [{ label: '依主題分堆', icon: 'group', tool: 'group_stickies', args: {} }]),
  quick: [{ id: 'sticky', title: '便利貼', act: '貼便利貼', icon: 'sticky-note', tint: 'cheese', order: 10, tool: 'create_sticky', plain: true, verb: '貼上去', hint: '想到什麼先貼著', args: (text) => ({ text }), run: ({ text } = {}) => fresh(text) }],
  commands: [{ id: 'sticky.new', title: '貼一張便利貼', icon: 'sticky-note', keywords: '便條 memo', run: () => fresh() }, { id: 'sticky.free', title: '便利貼牆', icon: 'sticker', keywords: '自由貼 白板', run: async () => { const { settings } = await import('../../core/settings.mjs'); settings.set('sticky.view', 'free'); go('#/sticky'); } }],
  widgets: [{ id: 'sticky.wall', title: '便利貼', desc: '最前面的幾張', icon: 'sticky-note', tint: 'cheese', sizes: ['s', 'm', 'l'], load: () => import('./widgets.mjs').then((m) => m.wall) }],
  samples({ create }) { [['買牛奶\n☐ 牛奶\n☐ 雞蛋\n☑ 吐司', 'cream'], ['主城的鐘每天只準兩次', 'purple'], ['週末想去的地方：海邊、舊書店', 'blue'], ['回覆房東訊息', 'pink']].forEach(([content, style], i) => create('sticky', { content, style, order: i, x: null, y: null, w: 190, h: 190 })); },
  onBoot() { addReminders('sticky', () => store.where('sticky', (o) => o.due && !o.deletedAt, { archived: false }).map((o) => ({ key: `sticky:${o.id}:${o.due}`, at: Date.parse(atISO(o.due, '09:00')), title: (o.content || '').split('\n')[0].slice(0, 40) || '便利貼', body: '便利貼上的日子到了', icon: 'sticky-note', tone: 'cheese', open: '#/sticky?at=' + o.id }))); }
});
