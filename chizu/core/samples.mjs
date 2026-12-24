// 範例資料：第一次打開時可以放一組進來看看，之後一次清掉（移到垃圾桶，30 天內救得回來）。
// 共用種類的範例在這裡；各模組自己的寫在 module.mjs 的 samples({ create, day, at, ids })。建立出來的物件都帶 sample:true。
import { store } from './store.mjs';
import { modules, isOn } from './registry.mjs';
import { settings } from './settings.mjs';
import { today, addDays, atISO, weekday, addMinutes, nowISO } from './time.mjs';
import { blockId } from './id.mjs';

const b = (type, content, more) => ({ id: blockId(), type, content, ...more });
export const samplesOf = () => store.everything().filter((o) => o.sample === true);   // 只認記號本身：別的東西剛好有個叫 sample 的欄位，不能一起清掉
export const hasSamples = () => samplesOf().length > 0;

function core({ create, day, at, ids }) {
  const T = today(), an = ids.an = create('person', { title: '小安', nick: '安', company: '起司工作室', role: '美術' }).id, zhe = ids.zhe = create('person', { title: '阿哲', role: '3D' }).id;
  const game = ids.game = create('project', { title: '遊戲開發計畫', desc: '原創開放世界，先做出能走的主城', icon: 'game-controller', due: day(60), start: day(-20) }).id;
  const chz = ids.cheese = create('project', { title: '起司開發工作區', desc: '把自己的工作區整理成順手的樣子', icon: 'kanban', due: day(30), start: day(-10) }).id;
  // 今天的四件事
  create('task', { title: '整理專案需求', due: T, priority: 'high', category: 'work', estimate: 45, status: 'doing', order: 1, checklist: [{ title: '列出一定要有的', completed: true }, { title: '問小安美術要多久', completed: false }, { title: '寫成一頁', completed: false }] });
  create('task', { title: '複習日文單字', due: T, category: 'study', estimate: 20, order: 2, repeat: { freq: 'daily', interval: 1 } });
  create('task', { title: '完成每日筆記', due: T, category: 'life', estimate: 10, order: 3 });
  create('task', { title: '整理創作素材', due: T, category: 'create', estimate: 30, order: 4, projectId: game, columnId: 'todo' });
  // 專案裡的
  create('task', { title: '整理功能需求', projectId: chz, columnId: 'todo', due: day(2), category: 'work', order: 1 });
  create('task', { title: '設計起司主介面', projectId: chz, columnId: 'todo', due: day(4), priority: 'high', category: 'create', assignee: an, estimate: 180, order: 2 });
  create('task', { title: '建立 AI 任務引擎', projectId: chz, columnId: 'doing', status: 'doing', start: day(1), due: day(8), category: 'work', order: 1 });
  create('task', { title: '設計品牌配色', projectId: chz, columnId: 'done', status: 'done', doneAt: atISO(day(-1), '17:20'), category: 'create', order: 1 });
  create('task', { title: '角色模型', projectId: game, columnId: 'doing', status: 'doing', start: day(1), due: day(12), category: 'create', assignee: zhe, order: 1 });
  create('task', { title: '世界觀設定', projectId: game, columnId: 'todo', due: day(6), category: 'create', order: 2 });
  create('task', { title: '主城場景', projectId: game, columnId: 'todo', due: day(20), category: 'create', order: 3 });
  create('task', { title: '戰鬥特效參考', projectId: game, columnId: 'done', status: 'done', doneAt: atISO(day(-3), '21:10'), category: 'create', order: 2 });
  // 日程
  create('event', { title: '專案週會', startAt: at(0, '10:30'), endAt: at(0, '11:30'), category: 'work', location: '線上會議', participants: [{ name: '小安', personId: an }, { name: '阿哲', personId: zhe }], reminders: [{ offsetMinutes: 15, channel: 'notification' }], linkedProjects: [chz] });
  ids.jp = create('event', { title: '日文複習', description: '複習文法與單字', startAt: at(0, '16:00'), endAt: at(0, '17:00'), category: 'study', flexibility: 'flexible', recurrence: { freq: 'weekly', interval: 1, byWeekday: [weekday(T)] }, reminders: [{ offsetMinutes: 30, channel: 'notification' }], followUp: { enabled: true, intervalMinutes: 30, maxAttempts: 2 }, checklist: [{ title: '準備文法書', completed: false }, { title: '帶筆記本', completed: false }] }).id;
  create('event', { title: '角色設定討論', startAt: at(1, '14:00'), endAt: at(1, '15:30'), category: 'create', location: '工作室', participants: [{ name: '小安', personId: an }], reminders: [{ offsetMinutes: 60, channel: 'notification' }], linkedProjects: [game] });
  create('event', { title: '和小安吃晚餐', startAt: at(2, '18:30'), endAt: at(2, '20:30'), category: 'life', location: '巷口義式小館', reminders: [{ offsetMinutes: 60, channel: 'notification' }] });
  create('event', { title: '去圖書館還書', startAt: at(4, '11:00'), endAt: at(4, '12:00'), category: 'life' });
  create('event', { title: '看展：光之間', startAt: at(5, '14:00'), endAt: at(5, '16:30'), category: 'fun', location: '市立美術館' });
  create('event', { title: 'N3 模擬考', startAt: day(9), endAt: day(9), allDay: true, category: 'study', priority: 'high', reminders: [{ offsetMinutes: 1440, channel: 'notification' }] });
  // 筆記
  create('note', { title: '新的遊戲開發企劃', icon: 'game-controller', tags: ['遊戲開發', '創作'], excerpt: '原創開放世界遊戲企劃', blocks: [b('heading', '核心概念', { level: 1 }), b('paragraph', '原創開放世界遊戲企劃'), b('checkbox', '完成角色設定', { checked: false })], links: [{ to: game, rel: '屬於' }] });
  create('note', { title: '文法：〜ておく', tags: ['日文'], excerpt: '事先做好、先放著。例：飲み物を買っておく。', blocks: [b('paragraph', '事先做好、先放著。'), b('quote', '飲み物を買っておく。（先把飲料買好）')], links: [{ to: ids.jp, rel: '相關' }] });
  create('note', { title: '週會記錄', tags: ['會議'], excerpt: '主城先排動線，再補燈光', blocks: [b('paragraph', '主城先排動線，再補燈光'), b('checkbox', '寄出會議記錄', { checked: true }), b('checkbox', '約下一次時間', { checked: false })] });
  // 還沒整理的
  create('inbox', { title: '', content: '如果主城的鐘每天只準兩次，大家會怎麼約見面？', type: 'text' });
  create('inbox', { title: '紫色特效的角色模型', content: '之前看到的，想找回來當參考', type: 'text' });
  create('inbox', { title: '', content: '買牛奶和雞蛋', type: 'text' });
  // 習慣與專注
  const logs = (f) => Object.fromEntries(Array.from({ length: 21 }, (_, i) => [day(-i - 1), f(i)]).filter((x) => x[1]));
  create('habit', { title: '喝水', icon: 'drop', color: '#A9CBE0', target: 8, unit: '杯', logs: { ...logs((i) => [8, 6, 8, 7, 8, 5, 8][i % 7]), [T]: 3 }, order: 1 });
  create('habit', { title: '日文單字', icon: 'translate', color: '#B8B0DF', logs: logs((i) => (i % 6 === 4 ? 0 : 1)), order: 2 });
  create('habit', { title: '伸展十分鐘', icon: 'person-arms-spread', color: '#B5CC95', logs: logs((i) => (i % 3 ? 1 : 0)), order: 3 });
  for (const [d, t, m, c] of [[0, '09:20', 25, 'work'], [-1, '10:00', 50, 'work'], [-1, '20:10', 25, 'study'], [-2, '15:00', 25, 'create'], [-3, '09:30', 75, 'work'], [-5, '21:00', 25, 'study']]) create('session', { title: '', type: 'focus', startAt: at(d, t), endAt: addMinutes(at(d, t), m), minutes: m, category: c });
}

export async function addSamples() {
  const { flush } = store, later = [], bad = (id, e) => console.error('範例沒有放成功', id, e); let n = 0;
  // 先把程式都載好，放的時候才能是同一個復原步驟
  const makers = (await Promise.all([...modules.values()].filter((m) => m.samples && isOn(m.id)).map(async (m) => { try { return [m.id, typeof m.samples === 'function' ? m.samples : await m.samples.load()]; } catch (e) { return void bad(m.id, e); } }))).filter(Boolean);
  store.tx('放入範例資料', () => {
    const ids = {}, ctx = { ids, day: (k = 0) => addDays(today(), k), at: (k, time) => atISO(addDays(today(), k), time), create: (kind, data) => { n++; return store.create(kind, { ...data, sample: true }); } };
    core(ctx);
    for (const [id, make] of makers) try { const r = make(ctx); if (r?.then) later.push(r.catch((e) => bad(id, e))); } catch (e) { bad(id, e); }
  });
  await Promise.all(later);                                                          // 有的要先載入程式才放得進來；不等的話，馬上按清掉就會漏掉它
  settings.set('samples.at', nowISO()); await flush(); return n;
}
export function removeSamples() { const list = samplesOf(); return store.remove(list.map((o) => o.id), { label: '清掉範例資料' }); }
