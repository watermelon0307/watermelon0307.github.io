// 約個進度：觀影清單（集）和閱讀清單（頁）共用的卡片、面板、放進共同日程。算法在 pace.mjs。
import { booked } from './pick-cover.mjs';
import { h, css, icon, btn, field, input, time } from '../social/kit.mjs';
import { MiniStore } from './store.mjs';
import { finish, step } from './pace.mjs';
await css(import.meta.url, './pace.css');
const WEEK = ['日', '一', '二', '三', '四', '五', '六'], int = (t) => parseInt(String(t).normalize('NFKC'), 10) || 0;
export const TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';
export const when = (s) => { const d = new Date(s.due); return time.day(s.due) + (d.getHours() || d.getMinutes() ? ' ' + time.clock(s.due) : ''); };

/** 進度卡。o：{ x, unit:'集|頁|%', at 我現在, total, low 大家最低的進度, name 日程的標題, key 日程用來認的欄位（film／book）, lock, fail } */
export function paceCard(app, o) {
  const { x, unit, at, total, lock } = o, s = app.store, g = step(x.data.pace, total, s.now()), act = (fn) => app.run(() => Promise.resolve(fn()).catch(o.fail));
  const to = (n) => (unit === '%' ? [h('i', String(n)), '%'] : ['第 ', h('i', String(n)), ' ' + unit]);
  if (!g) return lock ? null : h('button.pc-plan', { key: 'plan', onclick: () => planSheet(app, o) }, icon('calendar', 19), h('span', '約個進度'), icon('chevron-right', 16));
  const end = finish(x.data.pace, total), gap = g.to - at;
  return h('section.pc-goal', { key: 'goal' }, h('div', h('small', when(g)), h('b', '到', to(g.to)), h('p', gap > 0 ? '還差 ' + gap + (unit === '%' ? '%' : ' ' + unit) : '跟上了', end && !g.last ? h('span', time.date(end) + ' ' + (unit === '集' ? '看完' : '讀完')) : null)),
    !lock && h('div.do', btn('改', () => planSheet(app, o), { small: true }), btn('進日程', act(() => toCalendar(app, o)), { small: true, kind: 'soft' })));
}
function planSheet(app, o) {
  const { x, unit, total } = o, s = app.store, old = x.data.pace || {}, f = { per: old.per || (unit === '集' ? 3 : unit === '%' ? 10 : Math.max(10, Math.round((total || 240) / 6 / 10) * 10)), day: old.day ?? 0, t: old.t ?? '21:00', at: o.low || 0 };
  const num = (label, value, set, max) => input({ value, max, mode: 'numeric', raw: true, label, oninput: (t) => set(int(t)) });
  const l = app.stage.sheet({ title: '約個進度', body: () => [h('div.pc-line', { key: 'per' }, h('span', unit === '集' ? '每週看' : '每週讀'), num('每週多少', f.per, (n) => { f.per = n; }, 4), h('span', unit)),
    h('div.so-fld', { key: 'day' }, h('div.lb', '對進度的日子'), h('div.pc-days', { role: 'radiogroup', 'aria-label': '星期' }, [1, 2, 3, 4, 5, 6, 0].map((d) => h('button', { key: d, role: 'radio', 'aria-checked': f.day === d, 'aria-label': '星期' + WEEK[d], onclick: () => { f.day = d; l.redraw(); } }, WEEK[d])))),
    field('時間', input({ type: 'time', value: f.t, onchange: (t) => { f.t = t; } }), { key: 't' }), h('div.pc-line', { key: 'at' }, h('span', unit === '%' ? '從' : '從第'), num('從哪裡開始', unit === '%' ? f.at : f.at + 1, (n) => { f.at = Math.max(0, unit === '%' ? n : (n || 1) - 1); }, 5), h('span', unit + '開始'))],
  foot: [x.data.pace && btn('取消約定', app.run(async () => { await s.save(x.id, { data: { pace: null } }, { force: true }); l.close(); }), { kind: 'bad', class: 'fit' }),
    btn('說好了', app.run(async () => { if (!(f.per > 0)) { app.toast('每週至少一' + (unit === '%' ? '%' : unit)); return; } await s.save(x.id, { data: { pace: { from: time.dayKey(s.now()), at: f.at, per: Math.min(unit === '集' ? 200 : 2000, f.per), day: f.day, t: f.t || null } } }, { force: true }); l.close(); app.toast('說好了', { action: { label: '發到聊天', run: () => app.share(s.get(x.id)).catch(o.fail) } }); }), { kind: 'main' })] });
}
async function toCalendar(app, { x, total, name, key }) {
  const cal = new MiniStore(app.room.id, 'calendar'); await cal.open();
  try {
    const p = x.data.pace, g = step(p, total, app.store.now()), end = total ? finish(p, total) : null, due = g.due;
    const patch = { title: name, due, data: { tz: TZ(), [key]: x.id, repeat: g.last ? null : 'week', stop: end ? time.dayKey(end) : null, remind: 30, ...(p.t ? { allDay: null, start: null, end: new Date(due + 36e5).toISOString() } : { allDay: true, start: time.dayKey(due), end: null }) } }, old = cal.list('event').find((e) => e.data[key] === x.id);
    const e = old ? await cal.save(old.id, patch, { force: true }) : await cal.add('event', patch); booked(app, e, old);
  } finally { cal.close(); }
}
