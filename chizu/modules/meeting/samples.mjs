// 範例：上星期開過的一場、和接著要開的下一場，兩場連在一起才看得出「上次留下的」有什麼用
import { shortId } from '../../core/id.mjs';
import { addMinutes } from '../../core/time.mjs';

export function addMeetingSamples({ create, day, at }) {
  const id = () => shortId(), who = (name) => ({ id: id(), name }), people = ['小美', '阿哲'].map(who), t0 = at(-6, '14:00'), when = (n) => addMinutes(t0, n);
  const [a, b, c] = [{ title: '擺在哪裡', minutes: 10, spent: 9 * 60000 }, { title: '賣什麼', minutes: 15, spent: 22 * 60000 }, { title: '誰做什麼', minutes: 10, spent: 8 * 60000 }].map((x) => ({ id: id(), done: true, ...x })), [p, q] = [{ id: id(), text: '手作餅乾' }, { id: id(), text: '果醬' }];
  const last = create('meeting', {
    title: '週末市集', goal: '決定要不要報名，賣什麼', state: 'done', startAt: t0, endAt: when(45), startedAt: t0, endedAt: when(39), place: '小美家', people, agenda: [a, b, c],
    entries: [{ type: 'note', text: '入口旁邊的位子比較貴，但是人多', item: a.id, at: when(5) }, { type: 'decision', text: '租靠近水龍頭的攤位', why: '要洗器具，走遠了顧不到攤子', item: a.id, at: when(9) }, { type: 'decision', text: '先賣手作餅乾', why: '果醬要冰，第一次不要弄太複雜', item: b.id, at: when(30) }, { type: 'action', text: '問主辦單位能不能用電', who: '小美', due: day(2), item: c.id, at: when(34) }, { type: 'action', text: '試烤三種口味', who: '我', due: day(3), item: c.id, at: when(37) }].map((e) => ({ id: id(), ...e })),
    polls: [{ id: id(), q: '第一次賣什麼', options: [p, q], votes: [{ o: [p.id], k: id() }, { o: [p.id], k: id() }, { o: [q.id], k: id() }], open: false }], asks: [{ id: id(), text: '下雨的話還擺嗎？', done: false }], prep: [], recordings: [],
    minutes: { text: '決定報名週末市集，攤位選靠近水龍頭的。第一次只賣手作餅乾，果醬等有冰箱再說。還要確認現場能不能用電。', by: 'me', at: when(45) }
  });
  create('meeting', { title: '市集前的準備', goal: '把要帶的東西和分工定下來', state: 'plan', startAt: at(1, '19:30'), endAt: at(1, '20:15'), place: '線上', people: people.map((x) => ({ ...x, id: id() })), prevId: last?.id, agenda: [['上次說好的事', 5], ['口味與價錢', 15], ['要帶的東西', 10], ['下雨怎麼辦', 5]].map(([title, minutes]) => ({ id: id(), title, minutes })), prep: [{ id: id(), text: '帶試烤的餅乾', done: false }, { id: id(), text: '查附近的停車場', done: true }], entries: [], polls: [], asks: [], recordings: [] });
}
