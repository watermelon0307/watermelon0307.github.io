// 旅行手帳帶得走的東西：一張行程圖、放進共同日程、.ics 檔。
import { booked } from './pick-cover.mjs';
import { h, btn, waiting, time } from '../social/kit.mjs';
import { save } from '../social/media.mjs';
import { snap } from '../social/snap.mjs';
import { MiniStore } from './store.mjs';
import { photo } from './album-photos.mjs';
import { face, span, when } from './travel.mjs';
import { ics } from './travel-ics.mjs';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'], safe = (t) => (t || '旅行').replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 40);
function sheetOf(t) {
  const trip = t.trip, days = t.days, w = when(trip.data), pocket = t.stops(null), line = (x) => [x.data.how && h('p.how', h('time', ''), h('span', { 'data-no-hans': '' }, x.data.how)), h('p', h('time', x.data.t || ''), h('span', { 'data-no-hans': '' }, x.title))];
  return h('div.tv-poster', face(trip, { eye: null }), h('header', h('b', span(trip.data) || '還沒定日期'), h('span', days.length ? days.length + ' 天' : w.b)),
    days.map((day) => { const d = new Date(time.fromKey(day)), list = t.stops(day), title = trip.data.days?.[day]; return h('section', h('div.dd', h('b', String(d.getDate())), h('small', d.getMonth() + 1 + ' 月 週' + WEEK[d.getDay()])), h('div.ll', title && h('h3', { 'data-no-hans': '' }, title), list.length ? list.map(line) : h('p.none', '自由活動'))); }),
    pocket.length ? h('section', h('div.dd', h('small', '口袋')), h('div.ll', h('p', h('span', { 'data-no-hans': '' }, pocket.slice(0, 20).map((x) => x.title).join('、'))))) : null);
}
/** 行程圖：先看，再存。封面照片要先讀進來，不然圖上是空的 */
export async function poster(t) {
  const { app } = t; let blob = null, url = '';
  const l = app.stage.sheet({ title: '行程圖', full: true, onClose: () => { if (url) URL.revokeObjectURL(url); }, body: () => (url ? h('img.tv-shot', { src: url, alt: t.trip.title + '的行程' }) : waiting('排版中…')) });
  const node = sheetOf(t), box = h('div.tv-poster-box', { 'aria-hidden': 'true' }, node); t.v.el.append(box);
  try {
    const img = node.querySelector('.tv-face > img'); if (img) { img.src = await photo(t.trip.data.cover); await img.decode().catch(() => {}); img.classList.add('ok'); img.style.opacity = 1; }
    blob = await snap(node, { scale: 2, bg: true }); if (!l.open) return; url = URL.createObjectURL(blob); l.redraw(); l.foot(btn('存圖片', app.run(() => save(blob, safe(t.trip.title) + '.png', 'image/png')), { kind: 'main', block: true }));
  } catch (e) { l.close(); app.stage.fail(e); } finally { box.remove(); }
}
export async function toCalendar(t) {
  const { app } = t, trip = t.trip, how = await app.stage.choose({ title: '加入行事曆', items: [{ id: 'room', icon: 'calendar', title: '共同日程', sub: '整趟的日期' }, { id: 'file', icon: 'download', title: '行事曆檔', sub: '含每個行程' }] });
  if (how === 'file') { await save(ics({ trip, stops: t.s.list('stop', { parent: trip.id }) }), safe(trip.title) + '.ics', 'text/calendar'); return; }
  if (how !== 'room') return;
  const cal = new MiniStore(app.room.id, 'calendar'); await cal.open();
  try {
    const days = t.days, from = days[0], to = days[days.length - 1], data = { allDay: true, start: from, end: to > from ? to : null, tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei', place: trip.title, trip: trip.id }, old = cal.list('event').find((x) => x.data.trip === trip.id);
    const x = old ? await cal.save(old.id, { title: trip.title, due: time.fromKey(from), data }) : await cal.add('event', { title: trip.title, due: time.fromKey(from), data });
    booked(app, x, old);
  } finally { cal.close(); }
}
