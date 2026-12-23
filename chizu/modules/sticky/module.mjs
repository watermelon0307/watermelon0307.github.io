// 便利貼牆。畫面、引擎、模板都等打開才載；這裡只登錄資料種類、工具、指令、小工具，和待辦日程的同步。
import { defineModule } from '../../core/registry.mjs';
import { store } from '../../core/store.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { toISO, fmtRelDay, today } from '../../core/time.mjs';
import { keepInStep } from './sync.mjs';

const load = () => import('./tools.mjs'), date = (d) => ({ type: 'string', description: d + '，YYYY-MM-DD' });
const tool = (name, title, desc, perm, properties, required, more) => ({ name, title, desc, perm, params: { type: 'object', required, properties }, run: async (a, ctx) => (await load())[name](a, ctx), ...more });

export default defineModule({
  id: 'sticky', name: '便利貼牆', en: 'Sticky wall', icon: 'sticker', tint: 'cheese', group: 'make', order: 2, base: import.meta.url, desc: '自由貼、分組、連線、直接排期', keywords: '便籤 便利貼 靈感牆 腦力激盪 週計畫 回顧 SWOT',
  kinds: [{ kind: 'wall', name: '便利貼牆', icon: 'sticker', color: 'cheese', route: (o) => '#/sticky/' + o.id, text: (o) => [o.title, ...(o.doc?.nodes || []).map((n) => n.data?.title)].filter(Boolean).join('\n'), sub: (o) => `${store.all('sticky').filter((s) => s.wallId === o.id).length} 張便利貼`, defaults: () => ({ look: 'cream', doc: { nodes: [], edges: [] }, view: null, projectId: null, template: '', order: 0 }) }],
  tools: [
    tool('create_sticky', '貼便利貼', '在便利貼牆上貼一張或好幾張便利貼。一件事一張，短短的；可以指定顏色、貼在哪個區域、哪面牆、日期', 'create', { text: { type: 'string', description: '一張的內容；第一行是重點' }, texts: { type: 'array', items: { type: 'string' }, description: '一次貼好幾張時用' }, color: { type: 'string', enum: ['黃', '粉', '紫', '綠', '藍', '棕', '灰'] }, wall: { type: 'string', description: '牆的名稱或 id，沒給就是現在打開的或第一面' }, zone: { type: 'string', description: '貼在哪個區域（區域名稱）' }, due: date('截止日'), start: date('開始日') }, [], {
      brief: (a) => (a.texts?.length > 1 ? `貼 ${a.texts.length} 張便利貼` : `貼一張：${String(a.text || a.texts?.[0] || '').slice(0, 24)}`), bulk: (a) => a.texts?.length || 1,
      match: (t) => { const m = /^(?:幫我)?(?:貼|寫|新增|加|記)(?:一)?張?(?:新的)?便利貼[：:，,\s]*(.+)$/.exec(t.trim()); return m ? { args: { text: m[1].trim() }, score: 0.92 } : null; }
    }),
    tool('organize_stickies', '整理便利貼', '把一面牆上的便利貼分堆排整齊：依日期、顏色、內容或負責人。只改位置和區域，不改內容。會先說要分成幾堆', 'update', { wall: { type: 'string', description: '牆的名稱或 id' }, by: { type: 'string', enum: ['date', 'color', 'content', 'person'], description: 'date 日期、color 顏色、content 內容、person 負責人' } }, [], { brief: (a) => `依${{ color: '顏色', content: '內容', person: '負責人' }[a.by] || '日期'}整理便利貼`, preview: async (a, ctx) => (await load()).organize_preview(a, ctx), match: (t) => (/整理.{0,6}(便利貼|便籤)|(便利貼|便籤).{0,8}(整理|分類|排整齊)/.test(t) ? { args: { by: /顏色|顔色/.test(t) ? 'color' : /內容|主題|分類/.test(t) ? 'content' : /誰|負責/.test(t) ? 'person' : 'date' }, score: 0.9 } : null) }),
    tool('sticky_to_task', '便利貼變待辦', '把一張或好幾張便利貼變成待辦，之後兩邊會一起更新。可以順便給期限；要排成日程就把 as 設成 event', 'create', { ids: { type: 'array', items: { type: 'string' } }, find: { type: 'string', description: '便利貼裡的字，沒有 id 時用' }, due: date('期限'), as: { type: 'string', enum: ['task', 'event'] } }, [], { brief: (a) => `把${a.find ? `「${a.find}」` : '便利貼'}變成${a.as === 'event' ? '日程' : '待辦'}`, bulk: (a) => a.ids?.length || 1 })
  ],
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
    keepInStep();
    // 已經變成待辦、日程的由那邊提醒，不要叫兩次
    addReminders('sticky', async ({ from, to }) => {
      const live = (id) => { const o = id && store.peek(id); return o && !o.deletedAt; }, list = store.all('sticky', { archived: false }).filter((s) => s.reminders?.length && !s.done && (s.due || s.start) && !live(s.taskId) && !live(s.eventId)); if (!list.length) return [];
      const [{ remindersFor }, { titleOf }, { calTz }] = await Promise.all([import('../../cal/remind.mjs'), import('../../core/registry.mjs'), import('../../core/agenda.mjs')]);
      return remindersFor(list.map((s) => ({ ...s, kind: 'task', title: titleOf(s), due: s.due || s.start, status: 'todo' })), { from: toISO(new Date(from)), to: toISO(new Date(to)), tz: calTz() }).map((r) => { const s = store.peek(r.event.id) || {}, d = s.due || s.start; return { key: 'sticky:' + r.key, at: r.at, title: r.event.title, body: d === today() ? '便利貼上寫的，今天到期' : `便利貼上寫的，${fmtRelDay(d)}到期`, icon: 'sticker', open: `#/sticky/${s.wallId || ''}?at=${s.id}`, actions: [{ id: 'done', label: '做完了', run: () => store.update(s.id, { done: true }, { label: '完成便利貼' }) }] }; });
    });
  }
});
