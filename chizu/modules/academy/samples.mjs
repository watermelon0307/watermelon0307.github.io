// 範例資料：兩門課、一份作業、一份教材。日期由外面給，放進去後可以一次清掉。
import { store } from '../../core/store.mjs';
import { classRule } from './terms.mjs';
// 範例開機就會用到，自己切段，不為了它把整個文字引擎載進來
const paragraphsOf = (t) => t.split('\n\n').map((x) => x.trim()).filter(Boolean);

export default function academySamples({ create, day, ids }) {
  const course = (title, color, more) => create('course', { title, color, ...more });
  const jp = course('日文會話', '#7C6FD0', { teacher: '山本老師', room: 'E301', goal: '年底前能用日文聊十分鐘', order: 0, grades: [{ id: 'g1', title: '第一次小考', score: 86, max: 100, weight: null, date: day(-20) }, { id: 'g2', title: '口頭報告', score: 90, max: 100, weight: null, date: day(-6) }] });
  const st = course('統計學', '#3F9B74', { teacher: '林老師', room: 'C205', goal: '把信賴區間弄懂', order: 1, grades: [{ id: 'g3', title: '期中考', score: 74, max: 100, weight: 40, date: day(-12) }] });
  if (!store.peek('calendar_academy')) create('calendar', { id: 'calendar_academy', title: '課表', color: '#7C6FD0' });
  const cls = (c, slot) => create('event', { title: c.title, courseId: c.id, calendarId: 'calendar_academy', category: 'study', color: c.color, location: slot.room || c.room, template: 'lesson', props: { room: slot.room || c.room, teacher: c.teacher }, ...classRule(slot, null, day(-14)) });
  cls(jp, { day: 1, from: '10:20', to: '12:10' }); cls(jp, { day: 4, from: '13:10', to: '14:00' }); cls(st, { day: 2, from: '09:10', to: '12:10' }); cls(st, { day: 5, from: '14:10', to: '15:00', room: '電腦教室 B2' });
  const w = create('task', { title: '統計作業三：信賴區間', assignment: true, courseId: st.id, due: day(2), dueTime: '23:59', category: 'study', estimate: 90, note: '課本第 6 章，第 1–12 題' });
  create('task', { title: '做會的題目', parentId: w.id, courseId: st.id, category: 'study', status: 'done', doneAt: day(-1) + 'T20:30:00', order: 0 }); create('task', { title: '做卡住的第 9–12 題', parentId: w.id, courseId: st.id, category: 'study', order: 1 });
  create('task', { title: '日文作文：私の町', assignment: true, courseId: jp.id, due: day(5), category: 'study', estimate: 45 });
  const text = '最近、会社の昼休みに十五分だけ昼寝をするようになった。最初は、職場で寝るなんて恥ずかしいと思っていた。\n\nしかし、上司が「午後の仕事が進むなら、遠慮しないで寝たらいい」と言ってくれたので、試してみた。すると、三時ごろに必ず来ていた眠気がなくなり、残業も減った。\n\nただし、三十分以上寝ると、かえって頭がぼんやりしてしまう。長く寝ればいいというものではないらしい。';
  const book = create('textbook', { title: '昼寝の十五分', lang: 'ja', courseId: jp.id, readAt: day(-1) + 'T21:10:00', parts: paragraphsOf(text).map((t, i) => ({ id: 'p' + i, text: t, note: i === 0 ? '〜ようになった：變得會…' : '', read: i === 0 ? day(-1) : null })) });
  Object.assign(ids, { courseJp: jp.id, courseStat: st.id, textbook: book.id, assignment: w.id });
}
