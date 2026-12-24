import { defineModule } from '../../core/registry.mjs';
import { addReminders } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { B, L, N, P, S, T, kit } from '../home/life/tool.mjs';

const { run, say, inbox } = kit(() => import('./tools.mjs'), () => import('./say.mjs')), sealed = () => store.all('capsule').filter((c) => c.state !== 'opened');

export default defineModule({
  id: 'memories', name: '回憶館', en: 'Memories', icon: 'images', tint: 'strawberry', group: 'life', order: 11, base: import.meta.url, desc: '相簿、人生地圖、年度報告', keywords: '相簿 回顧 人生地圖 年度報告 時光膠囊 那年今天 旅程 回憶錄',
  // 照片在相冊、日記在手帳、旅行在旅行，這裡只把它們照時間編在一起；自己只存兩種：寫下來的一段回憶、封起來的時光膠囊。
  kinds: [
    { kind: 'memory', name: '回憶', icon: 'images', color: 'strawberry', route: (o) => '#/memories/m/' + o.id, when: (o) => o.date || null, text: (o) => [o.title, o.note, o.place?.name].filter(Boolean).join('\n'), defaults: { date: null, endDate: null, place: null, note: '', photos: [], people: [], category: '', life: false, songId: null } },
    { kind: 'capsule', name: '時光膠囊', icon: 'package', color: 'caramel', route: (o) => '#/memories/capsule/' + o.id, when: (o) => o.openAt || null, text: (o) => o.title, linkable: false, defaults: { openAt: null, sealedAt: null, sealedId: null, pass: false, state: 'sealed', openedAt: null } }
  ],
  tools: [
    T('add_memory', '寫下一段回憶', 'create', 'images', '把一件發生過的事記成回憶。life=true 會放上人生地圖（搬家、畢業、第一次出國這類大事）。', P({ title: S('發生了什麼'), date: S('哪天 YYYY-MM-DD，不知道就不填'), note: S('細節'), place: S('在哪裡'), people: L('和誰', { type: 'string' }), life: B('放上人生地圖') }, ['title']), { keywords: '回憶 記下 人生 里程碑', match: say('addMemory'), inbox: inbox('addMemory', '存成回憶', 'images'), brief: (a) => `記下「${a.title}」`, run: run('addMemory') }),
    T('create_capsule', '封一個時光膠囊', 'create', 'package', '把一段話或一整則筆記封進時光膠囊，到 open_date 才打得開，之前連使用者自己都看不到內容。封筆記時給 note（名稱或編號），不用再寫 text。', P({ title: S('膠囊外面寫什麼'), text: S('裡面的內容'), note: S('封哪一則筆記'), open_date: S('哪天打開 YYYY-MM-DD') }, ['open_date']), { keywords: '時光膠囊 未來 封起來', match: say('capsule'), hush: ['text'], brief: (a) => (a.open_date ? `封起來，${a.open_date} 才打得開` : '封一個時光膠囊'), run: run('capsule') }),
    T('year_report', '年度報告', 'read', 'sparkles', '算出一整年的數字：讀完的書、寫的筆記、專心的時間、作品、照片、手帳，還有最常一起的人，並打開年度報告那一頁。', P({ year: N('哪一年，不填就是今年') }), { keywords: '年度報告 年度回顧 這一年 總結', match: say('yearly'), run: run('yearly') }),
    T('look_back', '翻回憶', 'read', 'images', '看某天、某年某月、和某人、或某一趟旅行的回憶。', P({ text: S('想看什麼，例如「去年今天」「和小安」「台南」「2025 年 10 月」') }), { keywords: '去年今天 回顧 那年', match: say('lookBack'), run: run('lookBack') })
  ],
  commands: [
    { id: 'memories.write', title: '寫一段回憶', icon: 'images', keywords: '人生 記下', run: () => go('#/memories/new') }, { id: 'memories.capsule', title: '封一個時光膠囊', icon: 'package', keywords: '未來 信', run: () => go('#/memories/capsule/new') }, { id: 'memories.report', title: '年度報告', icon: 'sparkles', keywords: '一年 回顧', run: () => go('#/memories/report') }
  ],
  widgets: [{ id: 'memories.today', title: '那年今天', desc: '往年這幾天的照片', icon: 'images', sizes: ['s', 'm', 'l'], load: () => import('./widget.mjs').then((m) => m.Then) }],
  samples: async (ctx) => (await import('./samples.mjs')).memorySamples(ctx),
  onBoot() { addReminders('memories', async ({ from, to }) => sealed().map((c) => ({ key: 'cap-' + c.id, at: Date.parse(c.openAt), title: '有一個時光膠囊可以打開了', body: c.title, icon: 'package', open: '#/memories/capsule/' + c.id })).filter((x) => x.at >= from && x.at <= to)); }
});
