// 便利貼牆。畫面、引擎、模板都等打開才載；這裡只登錄資料種類、工具、指令、小工具，和待辦日程的同步。
import { defineModule, listenLater } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { toISO, fmtRelDay, today } from '../../core/time.mjs';

export default defineModule({
  id: 'sticky', name: '便利貼牆', en: 'Sticky wall', icon: 'sticker', tint: 'cheese', group: 'make', order: 2, base: import.meta.url, desc: '自由貼、分組、連線、直接排期', keywords: '便籤 便利貼 靈感牆 腦力激盪 週計畫 回顧 SWOT',
  kinds: [{ kind: 'wall', name: '便利貼牆', icon: 'sticker', color: 'cheese', route: (o) => '#/sticky/' + o.id, text: (o) => [o.title, ...(o.doc?.nodes || []).map((n) => n.data?.title)].filter(Boolean).join('\n'), sub: (o) => `${store.all('sticky').filter((s) => s.wallId === o.id).length} 張便利貼`, defaults: () => ({ look: 'cream', doc: { nodes: [], edges: [] }, view: null, projectId: null, template: '', order: 0 }) }],
  tools: () => import('./late.mjs').then((m) => m.tools),
  commands: [
    { id: 'sticky.new', title: '貼一張便利貼', icon: 'sticker', keywords: '便籤 寫', run: () => go('#/sticky?new=1') },
    { id: 'sticky.wall', title: '新增便利貼牆', icon: 'sticker', keywords: '腦力激盪 週計畫 回顧 SWOT 心情 模板', run: () => import('./walls.mjs').then((m) => m.newWallSheet()) }
  ],
  widgets: [{ id: 'sticky.pinned', title: '便利貼', desc: '釘在今日頁的便利貼', icon: 'sticker', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs') }],
  // 示範用的牆：剛打開就看得出來可以怎麼用
  samples: async ({ create, day, ids }) => {
    const { LOOKS, tiltFor } = await import('./look.mjs'), l = LOOKS[0], wall = create('wall', { title: '我的靈感牆', look: 'cream', doc: { nodes: [{ id: 'z_samples', type: 'zone', x: 400, y: -270, w: 504, h: 540, z: 0, rot: 0, style: {}, data: { title: '本週', tint: '#B5CC95' } }], edges: [] } }), at = [[-560, -240], [-320, -262], [-80, -236], [-548, 6], [-306, -12], [-66, 14], [430, -214], [662, -206]];
    [['設計起司 App', '#FFD66B', { due: day(2), priority: 'high' }], ['新增語音速記\n[x] 長按就錄\n[ ] 自動打成字\n[ ] 存進收件箱', '#F2B5BC', {}], ['建立 WebDAV 備份', '#A9CBE0', {}], ['新的遊戲靈感\n漂在天上的燈塔，每一層是一段回憶', '#B8B0DF', {}], ['主角的髮色\n再淡一點', '#FFD66B', { assignee: ids?.an }], ['買新的馬克筆', '#D9B48F', { done: true }], ['整理本週計畫', '#B5CC95', { due: day(0), zoneId: 'z_samples' }], ['角色服裝參考\n先找十張', '#FFD66B', { due: day(3), zoneId: 'z_samples' }]].forEach(([content, color, more], i) => { const o = create('sticky', { content, color, wallId: wall.id, x: at[i][0], y: at[i][1], w: l.w, h: l.h, z: i + 1, ...more }); store.update(o.id, { r: tiltFor('s' + i, 'cream') }, { undo: false }); });
  },
  onBoot() {
    listenLater(() => import('./sync.mjs').then((m) => m.inStep()));
    // 已經變成待辦、日程的由那邊提醒，不要叫兩次
    addReminders('sticky', async ({ from, to }) => {
      const live = (id) => { const o = id && store.peek(id); return o && !o.deletedAt; }, list = store.all('sticky', { archived: false }).filter((s) => s.reminders?.length && !s.done && (s.due || s.start) && !live(s.taskId) && !live(s.eventId)); if (!list.length) return [];
      const [{ remindersFor }, { titleOf }, { calTz }] = await Promise.all([import('../../cal/remind.mjs'), import('../../core/registry.mjs'), import('../../core/agenda.mjs')]);
      return remindersFor(list.map((s) => ({ ...s, kind: 'task', title: titleOf(s), due: s.due || s.start, status: 'todo' })), { from: toISO(new Date(from)), to: toISO(new Date(to)), tz: calTz() }).map((r) => { const s = store.peek(r.event.id) || {}, d = s.due || s.start; return { key: 'sticky:' + r.key, at: r.at, title: r.event.title, body: d === today() ? '便利貼上寫的，今天到期' : `便利貼上寫的，${fmtRelDay(d)}到期`, icon: 'sticker', open: `#/sticky/${s.wallId || ''}?at=${s.id}`, actions: [{ id: 'done', label: '做完了', run: () => store.update(s.id, { done: true }, { label: '完成便利貼' }) }] }; });
    });
  }
});
