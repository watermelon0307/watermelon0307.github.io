// 共同日程各頁與聊天卡片共用的零件與動作。
//   app 只要有 { store, room, stage, me, lead, share, open? }：小程式裡是 MiniApp，聊天室裡是 os/link/mini.mjs 給的那一個
import { h, icon, btn, input, field, css, avatar, name, tone, time } from '../social/kit.mjs';
import { locked, oops } from './parts.mjs';
import { said, SAY, SAY_ASK, asked, waitsMe, timeLine, dateLine, clock, wall, real, here } from './calendar-core.mjs';
await css(import.meta.url, './calendar.css');

/** 一小張日曆紙：幾月、幾號、星期幾 */
export function leaf(t, o = {}) { const d = new Date(t); return h('span.mcal-leaf', { class: [o.big && 'big', o.off && 'off'], 'aria-hidden': 'true' }, !o.bare && h('small', d.getMonth() + 1 + ' 月'), h('b', String(d.getDate())), h('small', o.big ? time.weekday(t) : '週' + time.weekShort(t))); }
export const who = (app, pid) => (pid === app.me ? '我' : app.room.nameOf(pid));
export const person = (app, pid, size = 28) => h('span.mcal-who', { key: pid }, avatar(app.room.person(pid), size), pid === app.me ? h('span', '我') : name(app.room.nameOf(pid), { class: 'so-clip' }));
/** 誰能改這件事：提出的人、管理者（兩個人的聊天兩個都可以） */
export const canEdit = (app, x) => !locked(app) && (x.author === app.me || app.lead);
/** 新增、改過、回覆過之後叫一聲：個人日程與桌面小組件要更新 */
export const changed = () => import('../shared/plans.mjs').then((m) => m.pull(true), () => {});

/** 清單裡的一列。o＝calendar-core 的一次；leaf＝左邊放日期而不是時間 */
export function line(app, o, onclick, { leaf: day = false, now = Date.now() } = {}) {
  const x = o.x, gone = x.state === 'canceled', v = said(x, app.me), past = (o.allDay ? o.end + 864e5 : o.end ?? o.at + 36e5) < now;
  const tag = gone ? '已取消' : waitsMe(app.room, x, app.me) ? '再確認' : v?.not?.includes(o.key) ? '這次不去' : v?.s === 'no' ? '不會到' : v?.s === 'maybe' ? '再說' : '';
  const sub = [day && !(o.allDay && o.first === o.last) && timeLine(o), x.data.place && [icon('map-pin'), h('span.so-clip', { 'data-no-hans': '' }, x.data.place)]].filter(Boolean);
  const yes = (x.marks || []).filter((m) => m.k === 'join' && m.v?.s === 'yes' && !m.v.stale).length;
  if (!sub.length && !app.room.direct && yes) sub.push(yes + ' 人會到');
  return h('button.mcal-row', { key: o.id, class: [hue(app, x.author), gone && 'gone', past && !gone && 'past', day && 'leaf'], onclick, 'aria-label': x.title + '，' + dateLine(o.at) + timeLine(o) },
    day ? leaf(o.at, { off: past || gone, bare: true }) : h('time', o.allDay ? '整天' : clock(o.at), o.end && !o.allDay && h('small', '到 ' + (o.last === o.first ? clock(o.end) : new Date(o.end).getMonth() + 1 + '/' + new Date(o.end).getDate()))), !day && h('i'),
    h('span.x', h('b.so-clip', x.title), sub.length ? h('small', sub) : null), x.data.repeat && icon('repeat', { style: { '--i': '14px', color: 'var(--ink3)' } }), tag && h('span.so-tag', { class: 'quiet' }, tag));
}

// ---------- 動作 ----------
/** 回覆。保留自己設過的提醒與「這幾次不去」 */
export async function answer(app, x, s, more = {}) {
  const old = said(x, app.me) || {}, v = { s, ...('r' in old && { r: old.r }), ...(old.not && { not: old.not }), ...more };
  for (const k in v) if (v[k] === undefined) delete v[k];
  try {
    const got = await app.store.mark(x.id, 'join', v); changed();
    if (x.state === 'ask' && got && got.state !== 'ask') app.stage.toast('約好了，已放進共同日程');
    return got;
  } catch (e) { oops(app)(e); return null; }
}
/** 改時間：兩個人的聊天、或我就是提的人 → 直接改（對方要再確認）；群組裡其他人 → 提一個時間給發起人選 */
export async function otherTime(app, x) {
  const mine = canEdit(app, x), t = await askTime(app.stage, x, mine ? '改時間' : '想改成什麼時候'); if (t == null) return null;
  if (!mine) { const r = await answer(app, x, 'alt', { t: new Date(t).toISOString() }); if (r) app.stage.toast('已告訴' + who(app, x.author)); return r; }
  try { const r = await app.store.save(x.id, moved(x, t)); changed(); app.stage.toast(app.room.direct ? '已改時間，等' + app.room.title + '確認' : '已改時間，請大家再確認'); return r; } catch (e) { oops(app)(e); return null; }
}
/** 整件事搬到 t，長度不變 */
export function moved(x, t) {
  const d = x.data, tz = d.tz || here();
  if (d.allDay) { const a = time.dayKey(t), n = d.end ? Math.round((time.fromKey(d.end) - time.fromKey(d.start)) / 864e5) : 0; return { due: t, data: { start: a, end: n ? time.dayKey(time.fromKey(a) + n * 864e5 + 432e5) : null } }; }
  return { due: t, data: { tz, end: d.end ? new Date(t + Date.parse(d.end) - x.due).toISOString() : null } };
}
/** 群組：發起人決定就這樣約 */
export async function decide(app, x) { try { const r = await app.store.save(x.id, { state: '' }); changed(); app.stage.toast('已放進共同日程'); return r; } catch (e) { oops(app)(e); return null; } }
export async function take(app, x, pid) {
  const { rpc } = await import('../social/net.mjs');
  try { await rpc('cal_take', { p_id: x.id, p_pid: pid }); await app.store.sync(); changed(); app.stage.toast('改成這個時間了'); } catch (e) { oops(app)(e); }
}
export async function cancel(app, x) {
  const ask = x.state === 'ask';
  if (!await app.stage.confirm({ title: ask ? '收回這個約定？' : '取消這個約定？', text: ask ? '大家就不用再回覆了。' : '說會到的人會收到通知。', ok: ask ? '收回' : '取消約定', cancel: '先不要', danger: true })) return false;
  try { await app.store.save(x.id, { state: 'canceled' }); changed(); app.stage.toast(ask ? '已收回' : '已取消'); return true; } catch (e) { oops(app)(e); return false; }
}

// ---------- 時間欄位 ----------
/** 日期（和時間）兩格。value＝{ date:'2026-12-26', time:'15:00' } */
export const whenInputs = (label, v, set, o = {}) => h('div.mcal-two', { class: o.day && 'one' }, input({ id: o.id, type: 'date', value: v.date, label: label + '日期', max: null, onchange: (t) => { if (t) set({ ...v, date: t }); } }), !o.day && input({ type: 'time', value: v.time, label: label + '時間', step: 300, onchange: (t) => { if (t) set({ ...v, time: t }); } }));
export const split = (t, tz) => { const s = new Date(wall(t, tz)).toISOString(); return { date: s.slice(0, 10), time: s.slice(11, 16) }; };
export const join = (v, tz) => real(Date.parse(v.date + 'T' + (v.time || '00:00') + ':00Z'), tz);

/** 問一個時間；預設是這件事現在的時間。回毫秒，取消回 null */
export async function askTime(stage, x, title) {
  const tz = here(), day = !!x.data.allDay, from = day ? time.fromKey(x.data.start) : x.due; let v = split(from, tz), err = '';
  const near = [[time.dayKey(from + 864e5), '隔天'], [time.dayKey(from + 7 * 864e5), '下週同一天']].map(([k, t]) => btn(t, () => { v = { ...v, date: k }; err = ''; l.redraw(); }, { small: true, kind: 'soft', key: t }));
  const l = stage.sheet({ title, body: () => [field(day ? '日期' : '時間', whenInputs(day ? '' : '新的', v, (n) => { v = n; err = ''; l.redraw(); }, { day }), { error: err }), h('div', { style: { display: 'flex', gap: '8px', marginTop: '14px' } }, near)],
    foot: btn('就這個時間', () => { const t = day ? time.fromKey(v.date) : join(v, tz); if (!Number.isFinite(t) || (day ? t + 864e5 : t) < Date.now()) { err = '這個時間已經過了'; l.redraw.now(); return; } if (t === from) { err = '跟原本一樣'; l.redraw.now(); return; } l.close(t); }, { kind: 'main' }) });
  const r = await l.done; return typeof r === 'number' ? r : null;
}

/** 回覆的三顆按鈕。ask＝還在約（可以／不行／改時間）；已經約好（會到／再說／不會） */
export function sayButtons(app, x, no = () => answer(app, x, 'no'), key0 = null) {
  const v = said(x, app.me), off = !!key0 && v?.s === 'yes' && !!v.not?.includes(key0), on = v?.stale ? null : off ? 'no' : v?.s, run = (fn) => app.stage.run(fn), key = (s, label, fn, main) => h('button', { key: s, class: main && on == null && 'main', 'aria-pressed': on === s, onclick: run(fn) }, label);
  return x.state === 'ask' ? [key('no', SAY_ASK.no, () => answer(app, x, 'no')), key('alt', '改時間', () => otherTime(app, x)), key('yes', SAY_ASK.yes, () => answer(app, x, 'yes'), true)]
    : [key('no', SAY.no, no), key('maybe', SAY.maybe, () => answer(app, x, 'maybe')), key('yes', SAY.yes, () => answer(app, x, 'yes', off ? { not: v.not.filter((k) => k !== key0) } : {}), true)];
}
/** 一個人一種顏色。兩個人剛好抽到同一色時，自己換一個，才分得出是誰提的 */
export function hue(app, pid) { const t = tone(pid); if (!app.room.direct || pid !== app.me) return t; const p = app.room.people.find((q) => !q.me); return p && tone(p.id) === t ? 't' + (+t.slice(1) + 3) % 8 : t; }
/** 現在卡在哪：一句話 */
export function stateLine(app, x) {
  const v = said(x, app.me), others = asked(app.room, x).filter((p) => !p.me);
  if (x.state === 'canceled') return '已取消';
  if (x.state !== 'ask') return v?.stale ? '時間改了，請再確認' : '已在共同日程';
  if (v?.stale) return '時間改了，請再確認';
  if (waitsMe(app.room, x, app.me)) return '等你回覆';
  if (app.room.direct) { const p = others[0], w = p && said(x, p.id); return !p ? '對方不在這裡了' : w?.s === 'no' && !w.stale ? app.room.title + '不行' : w?.s === 'alt' ? app.room.title + '想改時間' : '等' + app.room.title + '確認'; }
  const yes = others.filter((p) => { const w = said(x, p.id); return w?.s === 'yes' && !w.stale; }).length, alt = others.filter((p) => said(x, p.id)?.s === 'alt').length;
  return yes + '／' + others.length + ' 人可以' + (alt ? '，' + alt + ' 人想改時間' : '');
}
