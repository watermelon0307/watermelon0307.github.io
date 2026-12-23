import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';

const md = (d) => (d ? `${+d.slice(5, 7)}月${+d.slice(8, 10)}日` : '');
export default defineModule({
  id: 'countdown', name: '倒數', en: 'Countdown', icon: 'hourglass', tint: 'strawberry', group: 'small', order: 1, base: import.meta.url, desc: '重要的日子還有幾天', keywords: '紀念日 倒數日 生日 考試 農曆 還有幾天',
  // mode：until 等那一天｜since 從那天算起｜yearly 每年這一天。lunar {year?,month,day,leap}、festival 節日名稱（每年重算）、remind 提前幾天[]、first 第一天也算
  kinds: [{ kind: 'countdown', name: '倒數', icon: 'hourglass', color: 'strawberry', route: (o) => '#/countdown/' + o.id, when: (o) => (o.mode === 'until' ? o.date : null), text: (o) => [o.title, o.note].filter(Boolean).join('\n'),
    sub: (o) => (o.mode === 'yearly' ? '每年' + (o.festival || (o.lunar ? '農曆' : ' ' + md(o.date))) : o.mode === 'since' ? `從 ${o.date} 算起` : md(o.date)),
    defaults: { mode: 'until', date: null, lunar: null, festival: null, remind: [0, 1], time: '09:00', first: false, note: '', color: '#F2B5BC' } }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [{ id: 'countdown.new', title: '新的倒數', icon: 'hourglass', keywords: '紀念日 生日 考試', run: async () => { go('#/countdown'); (await import('./edit.mjs')).openEdit(); } }],
  widgets: [{ id: 'countdown.big', title: '倒數', desc: '最近的日子還有幾天', icon: 'hourglass', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Big) }],
  samples({ create, day }) {
    create('countdown', { title: 'N3 考試', mode: 'until', date: day(47), color: '#B8B0DF', remind: [0, 7], pinned: true });
    create('countdown', { title: '媽媽生日', mode: 'yearly', date: '1968-09-15', lunar: { year: 1968, month: 8, day: 15, leap: false }, color: '#F2B5BC', remind: [0, 7] });
    create('countdown', { title: '開始寫這個故事', mode: 'since', date: day(-264), color: '#A9CBE0', remind: [] });
    create('countdown', { title: '春節', mode: 'yearly', festival: '春節', color: '#FFD66B', remind: [7] });
  },
  onBoot() { addReminders('countdown', async (span) => (store.count('countdown') ? (await import('./days.mjs')).remindersFor(store.all('countdown', { archived: false }), span) : [])); }
});
