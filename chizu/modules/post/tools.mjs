import { store } from '../../core/store.mjs';
import { addMonths, today, dateOf } from '../../core/time.mjs';
import { parseWhen } from '../../nl/index.mjs';
import { arrivedAt, dayText, firstLine, send } from './letters.mjs';

export async function write({ body = '', date, to, send: now }) {
  if (date && date <= today()) throw new Error('送達的日子要在明天以後');
  const l = store.create('letter', { body, to: to ? 'friend' : 'self', toName: to || '', openAt: date || null }, { undo: false, label: '寫信' });
  if (!now || to) return { message: `信放在草稿裡了，看過再寄${date ? `，會在 ${dayText(date)}送到` : ''}`, ids: [l.id], open: '#/post/write/' + l.id, undo: () => store.remove(l.id, { undo: false }) };
  if (!date) throw new Error('還沒說哪一天送到'); const { back } = await send(l.id, { date });
  return { message: `封好寄出了，${dayText(date)}才打得開`, ids: [l.id], open: '#/post', undo: () => { back(); } };
}
export function list() {
  const all = store.all('letter'), here = all.filter((l) => arrivedAt(l)), way = all.filter((l) => l.state === 'sent' && !arrivedAt(l)).sort((a, b) => a.openAt.localeCompare(b.openAt)), read = all.filter((l) => l.state === 'open');
  return { message: [here.length ? `有 ${here.length} 封信到了，還沒拆` : '沒有新到的信', way.length && `${way.length} 封在路上，最近的一封 ${dayText(way[0].openAt)}到`, read.length && `拆開過 ${read.length} 封`].filter(Boolean).join('；'), data: { arrived: here.length, onTheWay: way.map((l) => dateOf(l.openAt)), read: read.map((l) => ({ id: l.id, first: firstLine(l.body) })) }, open: '#/post' };
}
// 「寫一封信給一年後的自己：記得去看海」
export function match(text, ctx) {
  if (!/(寫|寄|封).{0,4}信|時間膠囊|未來信/.test(text) || /郵件|email|gmail/i.test(text)) return null;
  const [head, ...rest] = text.split(/[：:]/), body = rest.join('：').trim(), when = parseWhen(head, ctx), years = /([一二兩三五十\d]+)年後/.exec(head), self = /自己|未來|時間膠囊/.test(head), who = /信給(?!未來|自己|.*(?:後|的自己))([^，,的\s]{1,8})/.exec(head)?.[1];
  const date = when?.date && when.date > today() ? when.date : years ? addMonths(today(), 12) : null; if (!self && !who && !date) return null;
  return { args: { body, ...(date && { date }), ...(who && { to: who }) }, score: 0.88, ...(!date && { ask: [{ field: 'date', text: '哪一天送到？', options: [{ label: '一個月後', value: addMonths(today(), 1) }, { label: '半年後', value: addMonths(today(), 6) }, { label: '一年後', value: addMonths(today(), 12) }] }] }) };
}
