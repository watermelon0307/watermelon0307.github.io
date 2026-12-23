import { defineModule } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { dateOf } from '../../core/time.mjs';

const T = () => import('./tools.mjs'), S = { type: 'string' }, event = { ...S, title: '哪場活動', description: '活動的名稱或編號；不給就用最近的一場' }, NAMES = { dinner: '聚餐', trip: '出遊', club: '社團', reunion: '同學會', party: '慶生', other: '活動' };
export default defineModule({
  id: 'events', name: '活動簿', en: 'Events', icon: 'ticket', tint: 'strawberry', group: 'small', order: 13, base: import.meta.url, desc: '約時間、名單、分帳與回顧', keywords: '活動 揪團 聚餐 同學會 出遊 社團 慶生 投票 約時間 邀請卡 分帳 名單 票 演唱會',
  kinds: [{ kind: 'gathering', name: '活動', icon: 'ticket', color: 'strawberry', route: (o) => '#/events/' + o.id, when: (o) => (o.startAt ? dateOf(o.startAt) : null), text: (o) => [o.title || NAMES[o.type], o.desc, o.place, o.recap, ...(o.guests || []).map((g) => g.name), ...(o.bring || []).map((b) => b.title), ...(o.agenda || []).map((a) => a.title)].filter(Boolean).join('\n'), sub: (o) => [NAMES[o.type], o.place].filter(Boolean).join('，') }],
  tools: [
    { name: 'create_event_plan', title: '辦一場活動', icon: 'ticket', perm: 'create', keywords: '揪團 聚餐 出遊 同學會 慶生 社團 約時間 投票', desc: '建立一場揪團、聚餐、出遊、社團或同學會，包含名單、要帶的東西、流程。給了日期就定下時間並放進日曆；沒給日期（或說要投票）就挑幾個使用者有空的時間，做成時間投票。', params: { type: 'object', properties: { text: { ...S, title: '一句話描述' }, title: { ...S, title: '名稱' }, type: { ...S, title: '類型', enum: ['dinner', 'trip', 'club', 'reunion', 'party', 'other'] }, date: { ...S, title: '哪一天（YYYY-MM-DD）' }, time: { ...S, title: '幾點（HH:mm）' }, minutes: { type: 'number', title: '幾分鐘' }, place: { ...S, title: '地點' }, people: { type: 'array', items: S, title: '找誰' }, options: { type: 'array', items: S, title: '讓大家選的時間', description: '例如 2026-12-26 18:30' }, bring: { type: 'array', items: S, title: '要帶的東西' }, agenda: { type: 'array', items: { type: 'object', properties: { time: S, title: S } }, title: '流程' }, desc: { ...S, title: '要跟大家說的' } } },
      brief: (a) => `辦活動：${a.title || String(a.text || '').slice(0, 30)}`, match: async (t) => (await T()).matchPlan(t), run: async (a) => (await T()).plan(a) },
    { name: 'poll_time', title: '時間投票', icon: 'calendar-search', perm: 'create', keywords: '哪天 有空 投票 喬時間', desc: '看一場活動的時間投票結果，拿到可以傳給大家的連結與文字；也可以加上新的候選時間（options），或把群組裡「小安：1、3 可以」這種回覆登記進去（replies）。', params: { type: 'object', properties: { event, options: { type: 'array', items: S, title: '加上這些時間' }, replies: { ...S, title: '大家的回覆' } } }, brief: (a) => (a.replies ? '登記大家的時間' : '看時間投票'), match: async (t) => (await T()).matchPoll(t), run: async (a) => (await T()).poll(a) }
  ],
  commands: [{ id: 'events.new', title: '約一場活動', icon: 'ticket', keywords: '揪團 聚餐 出遊 新增 投票', run: async () => { go('#/events'); (await import('./new.mjs')).openNew(); } }],
  samples: { load: () => import('./samples.mjs').then((m) => m.samples) }
});
