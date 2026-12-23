// 旅行的表單：開一本、加地點、加票、提醒。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { fmtShort, today } from '../../core/time.mjs';
import { Field, Toggle, confirm, sheet, toast } from '../../core/ui.mjs';
import { openForm } from '../home/life/form.mjs';
import { attempt } from '../home/life/kit.mjs';
import { TICKETS, addTrip, autoPack, currencyOf, dropStops, dropTicket, oneStop, saveStop, saveTicket, saveTrip, stopsOf, tickets, ticketsOf, trips } from './data.mjs';
import { PURPOSES, daysOfTrip, readBooking, readStop } from './facts.mjs';
import { warm } from './map.mjs';
import { CitiesField, SpotField } from './place.mjs';

const nameFor = (d) => (d.spots || []).map((s) => s.name).slice(0, 3).join('・');
export const openTrip = async ({ id, value } = {}) => {
  const old = id ? trips.peek(id) : null, t = await openForm({
    title: old ? '改這一本' : '開一本', ok: old ? '儲存' : '開一本', value: old || { purpose: ['城市走走'], ...value }, fields: [
      { id: 'spots', type: 'node', label: '去哪裡', required: '選一個地方', hint: (d) => (d.spots?.length > 1 ? '照這個順序走' : null), render: ({ value: v, put }) => html`<${CitiesField} value=${v || []} onChange=${put} />` },
      { id: 'start', label: '哪天出發', type: 'date', half: true, change: (v, d) => (v && (!d.end || d.end < v) ? { end: v } : {}) }, { id: 'end', label: '哪天回來', type: 'date', half: true, hint: (d) => (!d.start ? '還沒決定就空著，先放在「想去的」' : '') },
      { id: 'purpose', label: '去做什麼', type: 'multi', options: PURPOSES, hint: old ? null : '行李清單會照這個起草' }, { id: 'title', label: '名稱', placeholder: '不填就用地名', more: !old }, { id: 'budget', label: '預算（台幣）', type: 'money', half: true, more: true }, { id: 'currency', label: '當地的錢', half: true, more: true, placeholder: old ? currencyOf(old) : 'JPY' }, { id: 'photo', label: '封面照片', type: 'photo', more: true, hint: '不放就用那裡的地圖' }],
    save: async (d) => {
      const v = { ...d, title: d.title?.trim() || nameFor(d), currency: d.currency?.trim().toUpperCase().slice(0, 3) || null }; if (v.end && !v.start) throw Object.assign(new Error('也選一下哪天出發'), { field: 'start' }); if (v.start && v.end && v.end < v.start) throw Object.assign(new Error('回來的日子比出發早'), { field: 'end' });
      if (!old) return addTrip(v); const moved = old.start && v.start && v.start !== old.start && (stopsOf(id).some((s) => s.date) || ticketsOf(id).length), move = moved && await confirm({ title: '行程要一起移嗎？', text: `出發改成 ${fmtShort(v.start)}，每天的行程和票可以跟著一起移。`, ok: '一起移', cancel: '只改日期' }); return saveTrip(id, v, { move });
    }
  });
  if (t?.id && !old) { warm(); autoPack(t.id).then((r) => toast(`行李清單先列了 ${r.added} 樣`, { action: { label: '看看', run: () => import('../../core/router.mjs').then((m) => m.go(`#/travel/${t.id}/pack`)) } })).catch(() => {}); } return t;
};
/** 加地點：名稱欄直接貼 Google 地圖連結，會自己讀出位置 */
export const openStop = ({ tripId, id, date = null, value } = {}) => { const s = id ? oneStop(id) : null, t = trips.peek(tripId || s.tripId), near = s?.spot || t.spots?.[0]; return openForm({
  title: s ? '修改' : '加地點', size: 's', ok: s ? '儲存' : '加進來', value: s || { date, ...value }, remove: s && (() => attempt(() => dropStops(id), `拿掉「${s.title}」了`)), fields: [
    { id: 'title', label: '去哪裡', required: '寫一下要去哪裡', auto: !s, placeholder: '10:00 清水寺', change: (v) => { const r = /https?:|geo:/.test(v) ? readStop(v) : null; return r?.spot ? { title: r.title, spot: r.spot } : {}; } },
    { id: 'date', label: '哪天', type: 'pick', options: [{ v: null, label: '還沒排' }, ...daysOfTrip(t).map((d, i) => ({ v: d, label: `第 ${i + 1} 天・${fmtShort(d)}` }))], half: true }, { id: 'at', label: '幾點', type: 'time', half: true, when: (d) => !!d.date }, { id: 'spot', type: 'node', label: '在哪裡', render: ({ d, value: v, put }) => html`<${SpotField} value=${v} near=${near} name=${d.title} onChange=${put} />` },
    { id: 'stay', label: '待多久', type: 'opts', cols: 4, when: (d) => !!d.at, options: [{ v: 30, label: '30 分' }, { v: 60, label: '1 小時' }, { v: 120, label: '2 小時' }, { v: 240, label: '半天' }] }, { id: 'note', label: '備註', type: 'area', rows: 2, placeholder: '早點到、要預約、想吃什麼' }, { id: 'photos', label: '照片', type: 'photos', more: true }],
  save: (d) => { const r = s ? null : readStop(d.title); return saveStop(t.id, id, { ...d, title: r?.title || d.title, at: d.at || (d.date && r?.at) || null, spot: d.spot || r?.spot || null }); }
}); };
export const openTicket = ({ tripId, id, value } = {}) => { const k = id ? tickets.peek(id) : null, t = trips.peek(tripId || k.tripId), way = (d) => ['flight', 'train', 'bus', 'ship'].includes(d.type), stay = (d) => d.type === 'stay'; return openForm({
  title: k ? '改這張票' : '加票', ok: k ? '儲存' : '加進來', value: k || { type: 'flight', date: t.start, ...value }, remove: k && (() => attempt(() => dropTicket(id), '刪掉了')), fields: [
    !k && !value?.title && { id: 'mail', label: '貼上訂位信或簡訊', type: 'area', rows: 2, placeholder: '整封貼過來，會自己填', change: (v) => { const r = readBooking(v, today()); if (!r) return {}; const { score, price, ...x } = r; return { ...Object.fromEntries(Object.entries(x).filter(([, y]) => y)), ...(price && { price }) }; } },
    { id: 'type', type: 'opts', cols: 4, options: TICKETS }, { id: 'title', label: '名稱', required: '寫一下是什麼票', placeholder: '長榮 BR178、京都四條旅館' }, { id: 'from', label: '從', half: true, when: way, placeholder: 'TPE' }, { id: 'to', label: '到', half: true, when: way, placeholder: 'KIX' }, { id: 'date', label: '哪天', type: 'date', half: true }, { id: 'at', label: '幾點', type: 'time', half: true },
    { id: 'toDate', label: '退房、到達那天', type: 'date', half: true, when: (d) => stay(d) || way(d) }, { id: 'toAt', label: '幾點', type: 'time', half: true, when: (d) => stay(d) || way(d) }, { id: 'code', label: '訂位代號', half: true }, { id: 'seat', label: '座位、房型', half: true }, { id: 'address', label: '地址', when: (d) => !way(d), placeholder: '貼當地文字，給司機看' }, { id: 'phone', label: '電話', when: (d) => !way(d), inputmode: 'tel' },
    { id: 'price', label: '多少錢（台幣）', type: 'money', half: true }, { id: 'book', label: '順便記帳', type: 'toggle', when: (d) => !k && Number(d.price) > 0 }, { id: 'files', label: '票的檔案或截圖', type: 'files', hint: '存在這台裝置，沒有網路也打得開' }, { id: 'note', label: '備註', type: 'area', rows: 1, more: true }].filter(Boolean),
  save: async ({ mail, book, score, ...d }) => { if (d.toDate && d.date && d.toDate < d.date) throw Object.assign(new Error('到達比出發還早，看一下日期'), { field: 'toDate' }); const r = saveTicket(t.id, id, { ...d, ...(d.from && { from: d.from.trim() }), ...(d.to && { to: d.to.trim() }) }); if (book && d.price > 0) await (await import('./spend.mjs')).spend(t, { title: d.title, amount: +d.price, category: d.type === 'stay' ? '旅行' : d.type === 'show' ? '娛樂' : '交通', date: today() }); return r; }
}); };
export const openReminders = () => sheet(() => html`<${Prefs} />`, { title: '旅行的提醒', size: 's' });
function Prefs() { const [, tick] = useState(0), on = settings.get('travel.remind', true); return html`<div class="lf-form"><div class="lf-full"><${Field} label="出發前提醒" hint="一個月前看護照和簽證，前兩天看行李。機票和火車的時間在日程裡提醒。" row><${Toggle} on=${on} label="出發前提醒" onChange=${(v) => { settings.set('travel.remind', v); tick((n) => n + 1); }} /></${Field}></div></div>`; }
