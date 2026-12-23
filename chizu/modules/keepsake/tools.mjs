import { isDate } from '../../core/time.mjs';
import { allDays, faceOf, nextOf, save, typeOf } from './data.mjs';

export function add({ title, date, type = 'other', lunar, note = '' }) {
  if (!isDate(date)) throw new Error('日期要像 2023-09-05 這樣'); const t = typeOf({ type }), a = save(null, { title, date, type, note, count: t.count, first: !!t.first, style: t.style, remind: [0, 1], big: t.count === 'since', ...(lunar && { lunar: true }) }), f = faceOf(a); return { message: `放進紀念冊了：「${a.title}」，${f.lead}${f.big} ${f.unit}。`, ids: [a.id], open: '#/keepsake/' + a.id };
}
export function list({ title } = {}) {
  const all = allDays(), got = title ? all.filter((a) => a.title.includes(title) || typeOf(a).label === title) : all; if (!got.length) return { message: title ? `紀念冊裡沒有「${title}」，先加一個日子吧。` : '紀念冊還是空的。', data: [], open: '#/keepsake?add=1' };
  return { message: got.slice(0, 8).map((a) => { const f = faceOf(a); return `${a.title}：${f.lead}${f.big} ${f.unit}${f.next && f.next !== f.line ? `，${f.next}` : ''}`; }).join('\n'), data: got.map((a) => ({ id: a.id, title: a.title, date: a.date, next: nextOf(a).target, days: nextOf(a).days })), open: got.length === 1 ? '#/keepsake/' + got[0].id : '#/keepsake' };
}
