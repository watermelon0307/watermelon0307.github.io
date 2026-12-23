// 給模板中心的清單：一百多個版型都可以從那裡開一頁。
import { today } from '../../core/time.mjs';
import { LAYOUTS, USES, blankPage } from './layouts.mjs';
import { styleOf } from './styles.mjs';
import { needBook, validDate } from './data.mjs';

const vars = [{ id: 'date', label: '哪一天', type: 'date' }], use = Object.fromEntries(USES);
export const list = LAYOUTS.map((l) => ({ id: 'journal-' + l.id.replace('.', '-'), title: l.name, desc: `${styleOf(l.style).name}・${use[l.use] || '手帳'}`, icon: 'notebook', kind: 'journal', group: '手帳', vars, make: (v = {}) => ({ ...blankPage(l.id), date: validDate(v.date) || today(), bookId: needBook().id, mood: null, weather: null, place: '', tags: [] }) }));
