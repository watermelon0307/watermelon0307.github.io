// 預覽外掛時給它看的假資料：還沒安裝的外掛碰不到真的內容，預覽一樣看得出長什麼樣子。
import { today, addDays, atISO, nowISO } from '../core/time.mjs';

export function sampleData() {
  const T = today(), day = (n) => addDays(T, n), base = (kind, id, o) => ({ id: `sample_${kind}_${id}`, kind, tags: [], createdAt: atISO(day(-9), '09:00'), updatedAt: nowISO(), ...o });
  const mins = [50, 75, 25, 0, 100, 60, 45, 25, 80, 50, 0, 25, 90, 55];
  return {
    task: [['整理專案需求', 0, 'high'], ['回覆阿哲的信', 0], ['買牛奶和雞蛋', 0], ['把週會記錄寄出去', 1], ['預約牙醫', 3]].map(([title, d, priority], i) => base('task', i, { title, due: day(d), priority: priority || null, status: 'todo', category: ['work', 'work', 'life', 'work', 'life'][i] }))
      .concat(['讀完第三章', '換洗床單', '整理照片'].map((title, i) => base('task', 'd' + i, { title, status: 'done', doneAt: atISO(day(-i), '18:20') }))),
    event: [['專案週會', '10:30', '11:30'], ['日文複習', '16:00', '17:00']].map(([title, a, b], i) => base('event', i, { title, startAt: atISO(T, a), endAt: atISO(T, b), category: ['work', 'study'][i] })),
    note: [base('note', 1, { title: '週會記錄', text: '主城先排動線\n再補燈光\n下週三前交初稿', tags: ['會議'], excerpt: '主城先排動線' }), base('note', 2, { title: '想看的書', text: '小王子\n海邊的卡夫卡', tags: ['閱讀'], excerpt: '小王子' })],
    session: mins.flatMap((m, i) => (m ? [base('session', i, { type: 'focus', minutes: m, startAt: atISO(day(-i), ['09:20', '14:10', '20:30'][i % 3]), title: '' })] : [])),
    habit: [base('habit', 1, { title: '喝水', target: 8, unit: '杯', logs: { [T]: 3, [day(-1)]: 8, [day(-2)]: 6 } }), base('habit', 2, { title: '日文單字', target: 1, unit: '次', logs: { [day(-1)]: 1, [day(-2)]: 1 } })],
    expense: [['早餐', 65], ['捷運', 40], ['書', 380]].map(([title, amount], i) => base('expense', i, { title, amount, type: 'out', currency: 'TWD', date: day(-i), category: ['food', 'traffic', 'fun'][i] })),
    person: [base('person', 1, { title: '小安', nick: '安', birthday: '1998-03-12' }), base('person', 2, { title: '阿哲', nick: '哲' })], bookmark: [base('bookmark', 1, { title: 'MDN 網頁文件', url: 'https://developer.mozilla.org/' })]
  };
}
/** 預覽用的筆記，給匯出類的外掛試 */
export const sampleNote = () => ({ id: 'sample', kind: 'note', title: '讀書筆記', tags: ['閱讀'], blocks: [{ id: 'b1', type: 'heading', level: 1, content: '第一章', indent: 0 }, { id: 'b2', type: 'bullet', content: '主角搬到海邊', indent: 0 }, { id: 'b3', type: 'bullet', content: '遇到一隻貓', indent: 1 }, { id: 'b4', type: 'heading', level: 1, content: '第二章', indent: 0 }, { id: 'b5', type: 'paragraph', content: '天氣開始變冷。', indent: 0 }] });
