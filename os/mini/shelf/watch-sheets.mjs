// 觀影清單的面板：加一部、改一部、排一天、看完了、抽一部。
import { h, btn, textBtn, input, area, field, chips, switchRow, list, row, time, avatar } from '../../social/kit.mjs';
import { pickWorks } from '../../den/lib/works.mjs';
import { pickPeople } from '../parts.mjs';
import { bill } from './bill.mjs';
import { addOnce, commit, copyCover, dayField, draft, forget, pair, photo, seg } from './base.mjs';
import { filmId, iSaw, reviewId, same, wants } from './film.mjs';
import { toCalendar, offCalendar } from './plan.mjs';

const tidy = (t) => String(t || '').replace(/\s+/g, ' ').trim();
export const today = (app) => time.dayKey(app.store.now());
/** 在兩個人的聊天裡，一起看就是兩個人；群組先選自己 */
export const everyone = (app) => (app.room.direct ? app.room.people.map((p) => p.id) : [app.me]);
/** 片單裡用過的「哪裡看」，常用的在前 */
const places = (s) => { const n = new Map(); for (const x of s.list('film')) if (x.data.at) n.set(x.data.at, (n.get(x.data.at) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]).slice(0, 8); };

/** 加一部或改一部。加好了回傳那一部的 id，取消回 null */
export async function editFilm(app, x, start) {
  const s = app.store, saved = !x && !start ? draft('watch.' + app.room.id) : null, f = { title: '', body: '', t: '', y: '', by: '', min: '', at: '', alt: '', pic: null, art: 0, ...(x ? { title: x.title, body: x.body, ...x.data, ...start } : start || saved?.get() || {}) };
  let more = !!(x || f.alt || f.body || f.at), late = 0, dirty = false, done = false; const kept = f.pic;
  const set = (k, v) => { f[k] = v; dirty = true; saved?.set({ ...f }); }, soon = () => { clearTimeout(late); late = setTimeout(() => l.redraw(), 220); };
  const look = () => ({ title: tidy(f.title) || '片名', data: { ...f } });
  const l = app.stage.sheet({ title: x ? '改這部片子' : '加片子', full: true, focus: x ? false : '#watch-title', onClose: () => { clearTimeout(late); if (done) return; if (x && dirty) app.toast('改的還沒存', { action: { label: '接著改', run: () => editFilm(app, x, f) } }); }, body: () => [
    !x && !f.title && h('div.watch-mine', { key: 'mine' }, list(row({ icon: 'library', tone: 't7', title: '從我的坑單挑', onclick: app.run(async () => { const got = await fromMine(app); if (!got) return; done = true; saved?.clear(); l.close(got.length > 1 ? null : got[0].id); if (got.length > 1) app.toast('帶進來 ' + got.length + ' 部'); }) }))),
    h('div.watch-form', { key: 'form' }, h('div.watch-form-p', bill(look()), h('div.b', f.pic ? btn('拿掉照片', () => { set('pic', null); l.redraw(); }, { small: true }) : btn('換一張', () => { set('art', (+f.art || 0) + 1); l.redraw(); }, { icon: 'refresh', small: true }), btn(f.pic ? '換照片' : '用照片', app.run(async () => { const p = await photo(app, { ratio: 2 / 3, title: '裁成海報' }); if (p) { set('pic', p.id); l.redraw(); } }), { icon: 'image', small: true }))),
      h('div.watch-form-x', field('片名', area({ id: 'watch-title', value: f.title, max: 120, rows: 1, label: '片名', placeholder: '花樣年華', oninput: (t) => { set('title', t); soon(); } })),
        field('導演', input({ value: f.by, max: 40, label: '導演', oninput: (t) => { set('by', t); soon(); } })),
        pair(field('年份', input({ value: f.y, max: 9, mode: 'numeric', label: '年份', oninput: (t) => { set('y', t); soon(); } })), field('片長（分）', input({ value: f.min, max: 4, mode: 'numeric', label: '片長幾分鐘', oninput: (t) => set('min', t) }))),
        !x && !more && textBtn('多寫一點', () => { more = true; l.redraw(); }))),
    more && h('div', { key: 'more' }, field('電影還是影集', seg([['', '電影'], ['series', '影集']], f.t || '', (v) => { set('t', v); l.redraw(); }, { name: 'watch-t', label: '電影還是影集' })),
      field('哪裡看', input({ value: f.at, max: 40, label: '哪裡看', placeholder: '戲院、平台、誰家的硬碟', oninput: (t) => set('at', t) })), places(s).length ? h('div.shelf-tips', chips(places(s).map((p) => [p, p]), f.at, (v) => { set('at', v); l.redraw(); }, { label: '用過的地方' })) : null,
      field('原文片名', input({ value: f.alt, max: 120, label: '原文片名', raw: true, oninput: (t) => set('alt', t) })),
      field('為什麼想看', area({ value: f.body, max: 2000, label: '為什麼想看', placeholder: '誰推薦的、想看哪一段', oninput: (t) => set('body', t) })))
  ], foot: () => [btn(x ? '儲存' : '加進片單', app.run(async () => {
    const title = tidy(f.title); if (!title) { l.body.querySelector('#watch-title')?.focus(); throw new Error('先寫片名。'); }
    const min = +String(f.min).replace(/\D/g, '') || null, item = { title, body: String(f.body || '').trim(), data: { t: f.t || null, y: tidy(f.y) || null, by: tidy(f.by) || null, min: min && Math.min(min, 1999), at: tidy(f.at) || null, alt: tidy(f.alt) || null, pic: f.pic || null, art: +f.art || null } };
    if (x) { await commit(app, x, item); if (kept && kept !== f.pic) forget(kept); done = true; l.close(x.id); return; }
    const twin = s.list('film').find((o) => same(o.title) === same(title)); let id = filmId(app.room.id, title);
    if (twin) { const go = await app.stage.choose({ title: '片單裡有《' + twin.title + '》了', items: [{ id: 'open', icon: 'film', title: '看那一部' }, { id: 'new', icon: 'plus', title: '這是另一部，還是要加' }] }); if (!go) return; if (go === 'open') { done = true; saved?.clear(); l.close(twin.id); return; } id = undefined; }
    const got = await addOnce(s, 'film', item, id); if (!iSaw(got)) await s.mark(got.id, 'want').catch(() => {}); done = true; saved?.clear(); l.close(got.id);
  }), { kind: 'main' })] });
  return (await l.done) || null;
}

/** 從我的坑單帶電影、影集進來。標成只有自己看得到的不會出現在清單裡。看過的連分數一起帶，對方打了自己的才看得到 */
export async function fromMine(app) {
  const got = await pickWorks(app.stage, { max: 40, title: '從我的坑單挑片子', ok: '帶進來', only: (w) => !w.private && ['film', 'series'].includes(w.kind) }); if (!got?.length) return null; const s = app.store, out = [];
  for (const w of got) {
    let x = s.list('film').find((o) => same(o.title) === same(w.title)); if (!x) { const c = await copyCover(app, w); x = await addOnce(s, 'film', { title: w.title, data: { t: w.kind === 'series' ? 'series' : null, by: w.creator || null, y: w.year ? String(w.year) : null, alt: w.alt || null, pic: c?.id || null } }, filmId(app.room.id, w.title)); } out.push(x);
    if (w.state !== 'done') { if (!iSaw(x)) await s.mark(x.id, 'want').catch(() => {}); continue; }
    if (!iSaw(x)) await s.mark(x.id, 'seen', { d: (w.finished || '').length === 10 ? w.finished : time.dayKey(Date.parse(w.moved)) }).catch(() => {}); const id = reviewId(x.id, app.me); if (w.rating && !s.list('review', { parent: x.id }).some((r) => r.author === app.me)) await s.add('review', { parent: x.id, body: '', data: { r: w.rating } }, id).catch(() => {});
  }
  return out;
}

/** 排一天 */
export async function planFilm(app, x) {
  const s = app.store, d = x.data, f = { on: d.on || '', time: d.on ? d.time || '' : '20:00', place: d.place || '', who: d.on ? d.to || [] : wants(x).length ? wants(x) : everyone(app), cal: true };
  const l = app.stage.sheet({ title: d.on ? '改時間' : '排一天看', body: () => [
    pair(dayField('哪一天', f.on, (v) => { f.on = v; }, { min: today(app) }), field('幾點', input({ type: 'time', value: f.time, label: '幾點', onchange: (v) => { f.time = v; } }))),
    h('div.shelf-tips', chips(soon(app).map((k) => [k, time.day(time.fromKey(k))]), f.on, (v) => { f.on = v; l.redraw(); }, { label: '哪一天' })),
    field('在哪裡', input({ value: f.place, max: 60, placeholder: d.at || '客廳、戲院', label: '在哪裡', oninput: (v) => { f.place = v; } })),
    !app.room.direct && field('誰會來', pickPeople(app.room, f.who, (v) => { f.who = v; l.redraw(); })),
    list(switchRow({ icon: 'calendar', tone: 't3', title: '放進共同日程', on: f.cal, onchange: (v) => { f.cal = v; } }))
  ], foot: () => [d.on && btn('先不排', app.run(async () => { await s.save(x.id, { data: { on: null, time: null, place: null, to: null } }); if (d.cal) { await offCalendar(app, 'film:' + x.id); } l.close(); }), { class: 'fit' }), btn(d.on ? '改好了' : '排進去', app.run(async () => {
    if (Number.isNaN(time.fromKey(f.on))) throw new Error('先選哪一天。');
    await s.save(x.id, { data: { on: f.on, time: f.time || null, place: tidy(f.place) || null, to: f.who.length ? f.who : null, cal: f.cal || null } }, { force: true });
    let ok = true; if (f.cal) ok = await toCalendar(app, 'film:' + x.id, { title: '看《' + x.title + '》', day: f.on, time: f.time, minutes: d.min, place: tidy(f.place), who: f.who }); else if (d.cal) ok = await offCalendar(app, 'film:' + x.id);
    l.close(true); app.toast(ok === false ? '片單改好了。共同日程那一筆是別人排的，要請他改' : '排在' + time.day(time.fromKey(f.on)), ok === false ? {} : { action: { label: '發到聊天', run: () => app.share(x, '《' + x.title + '》' + time.day(time.fromKey(f.on)) + (f.time ? ' ' + f.time : '')).catch((e) => app.stage.fail(e)) } });
  }), { kind: 'main' })].filter(Boolean) });
  return l.done;
}
/** 今天、明天，和接下來的週五週六週日 */
function soon(app) { const t = time.fromKey(today(app)), out = []; for (let i = 0; i < 12 && out.length < 5; i++) { const d = new Date(t); d.setDate(d.getDate() + i); if (i < 2 || [0, 5, 6].includes(d.getDay())) out.push(time.dayKey(d)); } return out; }

/** 看完了：哪一天、和誰 */
export async function sawFilm(app, x) {
  const s = app.store, d = x.data, now = today(app), f = { day: d.on && d.on <= now ? d.on : now, with: d.to?.length ? d.to : everyone(app) };
  const l = app.stage.sheet({ title: '看完了', body: () => [dayField('哪一天看的', f.day, (v) => { f.day = v; }, { max: now }), field('和誰看', pickPeople(app.room, f.with, (v) => { f.with = v; l.redraw(); }))],
    foot: () => [btn('撕票', app.run(async () => {
      if (Number.isNaN(time.fromKey(f.day)) || f.day > now) throw new Error('日期要在今天以前。'); if (!f.with.length) throw new Error('選一下是誰看的。');
      if (f.with.length === 1 && f.with[0] === app.me && !d.day) { await s.mark(x.id, 'seen', { d: f.day }); if (d.on) await s.save(x.id, { data: { on: null, time: null, place: null, to: null } }); }   // 自己先看的，不算大家一起看
      else await s.save(x.id, { data: { day: f.day, with: f.with, was: d.day && d.day !== f.day ? [...(d.was || []), d.day].slice(-12) : d.was || null, at: d.at || d.place || null, on: null, time: null, place: null, to: null } }, { force: true });
      l.close(true);
    }), { kind: 'main' })] });
  return l.done;
}

/** 抽一部：先說今晚誰在、有多少時間 */
export async function drawFilm(app) {
  const s = app.store, f = { who: everyone(app), min: 0 }; let got = null, last = [];
  const pool = () => s.list('film', { where: (x) => !x.data.on && !f.who.some((p) => iSaw(x, p)) && (!f.min || (x.data.min && x.data.min <= f.min)) });
  const spin = () => { const all = pool(), rest = all.filter((x) => !last.includes(x.id)), from = rest.length ? rest : all; if (!rest.length) last = []; if (!from.length) { got = null; return; } const w = from.map((x) => 1 + wants(x).filter((p) => f.who.includes(p)).length * 2); let n = Math.random() * w.reduce((a, b) => a + b, 0); got = from[from.findIndex((_, i) => (n -= w[i]) < 0)] || from[0]; last.push(got.id); };
  const l = app.stage.sheet({ title: '抽一部', body: () => { const all = pool(); return [
    got ? h('div.watch-drawn', { key: got.id + last.length }, bill(got), h('div', h('b', got.title), h('small', [got.data.by, got.data.min && got.data.min + ' 分'].filter(Boolean).join('　')), wants(got).length ? h('span.watch-faces', wants(got).slice(0, 5).map((p) => avatar(app.room.person(p), 28)), '想看') : null))
      : h('div.watch-fan', { key: 'fan', 'aria-hidden': 'true' }, all.slice(0, 5).map((x) => bill(x, { small: true }))),
    !app.room.direct && field('今天誰在', pickPeople(app.room, f.who, (v) => { f.who = v; got = null; last = []; l.redraw(); l.foot(foot()); })),
    field('有多少時間', seg([[0, '不限'], [100, '100 分內'], [130, '130 分內']], f.min, (v) => { f.min = +v; got = null; last = []; l.redraw(); l.foot(foot()); }, { name: 'watch-min', label: '有多少時間' })),
    !all.length ? h('p.so-lead', f.min ? '沒有寫著片長、又短到剛好的片子。' : '想看的都看完了，先加幾部。') : null
  ]; } });
  const foot = () => { const n = pool().length; return got ? [btn('再抽一次', () => { spin(); l.redraw(); }, { disabled: n < 2 }), btn('就看這部', () => l.close(got.id), { kind: 'main' })] : [btn('抽', () => { spin(); l.redraw(); l.foot(foot()); }, { kind: 'main', icon: 'shuffle', disabled: !n })]; };
  l.foot(foot());
  return (await l.done) || null;
}
