// 保固快到、退貨期限快到，提前幾天早上說一聲。
import { addDays, atISO, fmtDate, today } from '../../core/time.mjs';
import { covered } from './data.mjs';
const EARLY = { warranty: 14, return: 2 };
export const list = () =>
  covered().map(({ r, what, date }) => {
    const early = addDays(date, -EARLY[what]),
      day = early < today() ? date : early;
    return {
      key: `receipts:${r.id}:${what}:${date}`,
      at: atISO(day, '10:00'),
      title: what === 'warranty' ? `${r.shop || r.title} 的保固快到了` : `${r.shop || r.title} 可以退貨的時間快過了`,
      body: `${fmtDate(date)}到期`,
      icon: 'shield-check',
      open: '#/receipts/' + r.id
    };
  });
