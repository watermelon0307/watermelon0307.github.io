import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { dateOf } from '../../core/time.mjs';

const NAMES = { dinner: '聚餐', trip: '出遊', club: '社團', reunion: '同學會', party: '慶生', other: '活動' };
export default defineModule({
  id: 'events', name: '活動簿', en: 'Events', icon: 'ticket', tint: 'strawberry', group: 'small', order: 13, base: import.meta.url, desc: '約時間、名單、分帳與回顧', keywords: '活動 揪團 聚餐 同學會 出遊 社團 慶生 投票 約時間 邀請卡 分帳 名單 票 演唱會',
  kinds: [{ kind: 'gathering', name: '活動', icon: 'ticket', color: 'strawberry', route: (o) => '#/events/' + o.id, when: (o) => (o.startAt ? dateOf(o.startAt) : null), text: (o) => [o.title || NAMES[o.type], o.desc, o.place, o.recap, ...(o.guests || []).map((g) => g.name), ...(o.bring || []).map((b) => b.title), ...(o.agenda || []).map((a) => a.title)].filter(Boolean).join('\n'), sub: (o) => [NAMES[o.type], o.place].filter(Boolean).join('，') }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'events.new', title: '約一場活動', icon: 'ticket', keywords: '揪團 聚餐 出遊 新增 投票', run: async () => { go('#/events'); (await import('./new.mjs')).openNew(); } }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
