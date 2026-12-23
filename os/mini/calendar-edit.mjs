// 共同日程：新增與修改一件事。整頁的表單，和從聊天來的「確認約定」小面板，用的是同一份草稿。
//   草稿 d：{ id, title, allDay, tz, a:{date,time}, b:{date,time}|null, place, body, repeat, stop, remind, cap, who, msg, quote, alt, ask, share }
//   時間一律存「活動當地」的日期與時刻，送出時才換成絕對時間。
import { h, icon, btn, input, area, field, select, chips, stepper, switchRow, time } from '../social/kit.mjs';
import { pickPeople, oops } from './parts.mjs';
import { whenInputs, split, join, changed } from './calendar-parts.mjs';
import { here, REMIND, REMIND_DAY, REPEAT, ZONES, zoneName, clock, dateShort } from './calendar-core.mjs';

const HOUR = 36e5, DAY = 864e5;
const nextHour = (day) => { const n = new Date(); n.setMinutes(0, 0, 0); const t = +n + HOUR; if (!day || time.dayKey(t) === day) return t; return time.fromKey(day) + (time.dayKey() === day ? n.getHours() + 1 : 19) * HOUR; };
/** 新的草稿。from＝os/shared/when.mjs 讀出來的結果，或 { at, end, allDay } */
export function fresh(app, from = {}) {
  const tz = here(), at = from.at ?? nextHour(from.day), allDay = !!from.allDay, end = from.until ?? from.end;
  return { title: from.title || '', place: from.place || '', body: from.body || '', allDay, tz, a: split(at, tz), b: end && end > at ? split(end, tz) : null, repeat: from.repeat || null, stop: null, remind: allDay ? 180 : 30, cap: null, who: null,
    msg: from.msg || null, quote: from.quote || '', alt: from.alt || null, ask: app.room.direct || !!from.msg, share: true };
}
export function edit(x) {
  const d = x.data, tz = d.tz || here();
  return { id: x.id, title: x.title, place: d.place || '', body: x.body, allDay: !!d.allDay, tz, a: d.allDay ? { date: d.start, time: '19:00' } : split(x.due, tz), b: d.end ? (d.allDay ? { date: d.end, time: '20:00' } : split(Date.parse(d.end), tz)) : null,
    repeat: d.repeat || null, stop: d.stop || null, remind: d.remind ?? null, cap: d.cap || null, who: d.who || null, ask: x.state === 'ask', share: false };
}
function patch(d) {
  const title = d.title.replace(/\s+/g, ' ').trim(), bad = (m) => { throw new Error(m); };
  if (!title) bad('先寫是什麼事。');
  const p = { title, body: d.body.trim(), data: { tz: d.tz, place: d.place.trim() || null, repeat: d.repeat, stop: d.repeat ? d.stop : null, remind: d.remind, cap: d.cap, who: d.who?.length ? d.who : null } };
  if (d.allDay) {
    const s = d.a.date, e = d.b?.date; if (e && e < s) bad('結束要在開始之後。');
    Object.assign(p.data, { allDay: true, start: s, end: e && e > s ? e : null }); p.due = join({ date: s, time: '00:00' }, d.tz);
  } else {
    p.due = join(d.a, d.tz); const e = d.b ? join(d.b, d.tz) : null; if (e != null && e <= p.due) bad('結束要在開始之後。');
    Object.assign(p.data, { allDay: null, start: null, end: e ? new Date(e).toISOString() : null });
  }
  if (!Number.isFinite(p.due)) bad('選一下是哪一天。');
  if (!d.id && !d.repeat && (d.allDay ? p.due + DAY : p.due) < Date.now() - 5 * 6e4) bad('這個時間已經過了。');
  return p;
}
/** 送出。回傳存好的那一筆；這句話已經有人加過就回傳那一筆 */
async function submit(app, d) {
  const p = patch(d);
  if (d.id) { const x = await app.store.save(d.id, p); changed(); return x; }
  if (d.msg) p.data.msg = String(d.msg);
  let x;
  try { x = await app.store.add('event', { ...p, state: d.ask ? 'ask' : '' }); } catch (e) {
    if (e.code !== 'LINK_ALREADY') throw e;
    await app.store.sync(); app.stage.toast('這句話已經加過了'); return app.store.list('event').find((o) => o.data.msg === String(d.msg)) || null;
  }
  changed();
  if (d.share) try { await app.share(x); } catch (e) { app.stage.fail(e); return x; }
  app.stage.toast(x.state === 'ask' ? (app.room.direct ? '等' + app.room.title + '確認' : '等大家回覆') : '已放進共同日程');
  return x;
}

// ---------- 欄位（兩種外觀共用） ----------
/** 改開始：結束跟著走，長度不變 */
function setStart(d, v) { if (d.b) { const n = join(d.b, 'UTC') - join(d.a, 'UTC'); d.b = split(join(v, 'UTC') + n, 'UTC'); } d.a = v; }
const starts = (d, draw) => field(d.b ? '開始' : d.allDay ? '日期' : '時間', whenInputs('開始', d.a, (v) => { setStart(d, v); d.alt = null; draw(); }, { day: d.allDay }));
const ends = (d, draw) => (d.b ? field('結束', whenInputs('結束', d.b, (v) => { d.b = v; draw(); }, { day: d.allDay })) : null);
const endLink = (d, draw) => h('button.mcal-more', { key: 'end', onclick: () => { d.b = d.b ? null : split(join(d.a, 'UTC') + (d.allDay ? DAY : HOUR), 'UTC'); draw(); } }, icon(d.b ? 'minus' : 'plus'), d.b ? '不設結束' : d.allDay ? '不只一天' : '設結束時間');
/** 話裡沒說上午還是下午：兩個都給，按一下就換 */
function twice(d, draw) { if (!d.alt) return null; const a = join(d.a, d.tz), t = [a, d.alt].sort((x, y) => x - y); return h('div', { key: 'alt', style: { marginTop: '10px' } }, chips(t.map((x) => [x, clock(x)]), a, (x) => { const o = d.alt === x ? a : d.alt; setStart(d, split(x, d.tz)); d.alt = o; draw(); }, { label: '上午或下午' })); }
const place = (d) => field('地點', input({ value: d.place, max: 80, placeholder: '在哪裡見', oninput: (t) => { d.place = t; } }));
const people = (app, d, draw) => (app.room.direct ? null : field('找誰', h('div', { role: 'group' }, chips([[false, '所有人'], [true, '選幾位']], !!d.who, (v) => { d.who = v ? [app.me] : null; draw(); }, { label: '找誰' }), d.who && h('div', { style: { marginTop: '12px' } }, pickPeople(app.room, d.who, (ids) => { d.who = ids.includes(app.me) ? ids : [app.me, ...ids]; draw(); })))));

/** 小面板：從聊天的一句話、或日曆底下那一格來的。確認時間就送出，要更細就打開整頁 */
export async function confirmSheet(app, d) {
  let full = false, l = null; const draw = () => l.redraw();   // 面板一開就會先畫一次，draw 要先有
  l = app.stage.sheet({ title: d.msg ? '確認約定' : '新的約定', focus: d.title ? false : '.mcal-title', body: () => [
    d.quote && h('p.mcal-from', { key: 'q' }, icon('quote'), h('span', d.quote)),
    field('要做什麼', input({ value: d.title, max: 60, placeholder: '開會、吃飯、看展', oninput: (t) => { d.title = t; } })),
    starts(d, draw), twice(d, draw), ends(d, draw), endLink(d, draw), h('div', { style: { height: '20px' } }), place(d), people(app, d, draw) && h('div', { style: { marginTop: '20px' } }, people(app, d, draw))
  ], foot: () => [btn('更多設定', () => { full = true; l.close(); }, { class: 'fit' }), btn(d.ask ? (app.room.direct ? '發給對方' : '發到聊天') : '新增', app.stage.run(async () => { try { const x = await submit(app, d); l.close(x || undefined); } catch (e) { oops(app)(e); } }), { kind: 'main' })] });
  const t = l.body.querySelector('.so-in1'); t?.classList.add('mcal-title');
  const r = await l.done; if (full) return form(app, d); return r || null;
}

/** 整頁的表單 */
export async function form(app, d) {
  const first = JSON.stringify(d), v = app.stage.push((v) => {
    v.title(d.id ? '修改約定' : '新的約定');
    const draw = () => v.redraw(); let more = !!(d.id && (d.tz !== here()));
    v.guard(async () => JSON.stringify(d) === first || app.stage.confirm({ title: '不存了？', text: '剛剛填的不會留下。', ok: '不存', cancel: '繼續填' }));
    v.draw(() => {
      const set = d.allDay ? REMIND_DAY : REMIND, cur = set.some((x) => x[0] === d.remind) ? set : [...set, [d.remind, d.remind + ' 分鐘前']];
      return h('div.mcal-form',
        field('要做什麼', input({ value: d.title, max: 60, placeholder: '開會、吃飯、看展', oninput: (t) => { d.title = t; } })),
        h('div.so-list', switchRow({ title: '整天', on: d.allDay, onchange: (on) => { d.allDay = on; d.remind = d.remind == null ? null : on ? 180 : 30; if (on && d.b && d.b.date === d.a.date) d.b = null; draw(); } })),
        starts(d, draw), twice(d, draw), ends(d, draw), endLink(d, draw),
        h('div', { style: { height: '20px' } }), place(d),
        h('div', { style: { height: '20px' } }), field('重複', chips([[null, '不重複'], ...Object.entries(REPEAT)], d.repeat, (r) => { d.repeat = r; draw(); }, { label: '重複' })),
        d.repeat && field('重複到', h('div', { key: 'stop', class: 'mcal-two' }, input({ type: 'date', value: d.stop || '', label: '重複到哪一天', min: d.a.date, onchange: (t) => { d.stop = t || null; draw(); } }), btn('一直重複', () => { d.stop = null; draw(); }, { disabled: !d.stop }))),
        field('提醒', select(cur.map(([k, t]) => [k ?? '', t]), d.remind ?? '', (t) => { d.remind = t === '' ? null : +t; }, { label: '提醒' })),
        people(app, d, draw),
        !app.room.direct && h('div.so-list', switchRow({ title: '人數上限', on: d.cap != null, onchange: (on) => { d.cap = on ? Math.max(2, Math.min(8, app.room.people.length)) : null; draw(); } }), d.cap != null && h('div.so-row.bare', h('span.so-row-x', h('b', '名額')), stepper(d.cap, (n) => { d.cap = n; draw(); }, { min: 2, max: 999, label: '名額' }))),
        field('說明', area({ value: d.body, max: 2000, rows: 2, placeholder: '要帶什麼、注意什麼', oninput: (t) => { d.body = t; } })),
        more ? field('時區', select((ZONES.some((z) => z[0] === d.tz) ? ZONES : [[d.tz, zoneName(d.tz)], ...ZONES]).concat(ZONES.some((z) => z[0] === here()) || d.tz === here() ? [] : [[here(), zoneName(here())]]), d.tz, (z) => { d.tz = z; draw(); }, { label: '時區' }), { hint: !d.allDay && d.tz !== here() ? '你這裡是 ' + dateShort(join(d.a, d.tz)) + clock(join(d.a, d.tz)) : '' })
          : h('button.mcal-more', { key: 'tz', onclick: () => { more = true; draw(); } }, icon('globe'), zoneName(d.tz).replace(/時間$/, '') + '時間'),
        !d.id && h('div.so-list', !app.room.direct && !d.msg && switchRow({ title: '先問大家', sub: d.ask ? '你決定後才放進日程' : '', on: d.ask, onchange: (on) => { d.ask = on; draw(); } }), switchRow({ title: '發到聊天', on: d.share, onchange: (on) => { d.share = on; } })),
        h('div', { style: { height: '12px' } }));
    });
    v.foot(btn(d.id ? '儲存' : app.room.direct ? '送出，等' + app.room.title + '確認' : '新增', app.stage.run(async () => { try { const x = await submit(app, d); v.guard(null); v.close(x); } catch (e) { oops(app, draw)(e); } }), { kind: 'main' }));
  });
  return (await v.done) || null;
}
