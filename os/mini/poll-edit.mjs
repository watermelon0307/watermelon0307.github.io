// 發起投票：一般的投票，和「每週觀影會」（選好片子就自動放進共同日程與觀影清單）。
import { h, icon, btn, iconBtn, input, area, field, segmented, chips, select, switchRow } from '../social/kit.mjs';
import { oops } from './parts.mjs';
import { MiniStore } from './store.mjs';
import { whenInputs, split, join } from './calendar-parts.mjs';
import { here } from './calendar-core.mjs';
import { options } from './poll-core.mjs';
import { shelf, SHOWS } from './library-core.mjs';

const HOUR = 36e5, DAY = 864e5, LEFT = [[null, '不限時'], [HOUR, '1 小時'], [DAY, '1 天'], [3 * DAY, '3 天'], ['own', '自訂']];
const saturday = () => { const d = new Date(); d.setHours(20, 0, 0, 0); d.setDate(d.getDate() + ((6 - d.getDay() + 7) % 7 || 7)); return +d; };
export function fresh(club = false, from = {}) {
  const tz = here(); return { club, title: from.title ?? (club ? '這週看哪一部' : ''), body: '', opts: from.opts || [{ t: '' }, { t: '' }], way: 'one', secret: false, add: club, left: null, own: split(Date.now() + DAY, tz), at: split(from.at || saturday(), tz), len: from.len || 120, place: from.place || '', tz, share: true };
}
export function edit(x) {
  const d = x.data, tz = d.club?.tz || here(), v = fresh(!!d.club);
  return { ...v, id: x.id, was: x, title: x.title, body: x.body, opts: d.options.map((o) => ({ ...o, old: true })), way: d.rank ? 'rank' : d.many ? 'many' : 'one', secret: !!d.secret, add: !!d.add, left: d.until ? 'own' : null, own: split(d.until ? Date.parse(d.until) : Date.now() + DAY, here()), tz, at: d.club ? split(Date.parse(d.club.at), tz) : v.at, len: d.club?.len || 120, place: d.club?.place || '', share: false };
}
/** 觀影會下一次：時間往後一週，沒選上的片子留著 */
export function again(x) { const w = x.data.win || []; let at = Date.parse(x.data.club.at); do at += 7 * DAY; while (at < Date.now()); return fresh(true, { title: x.title, at, len: x.data.club.len, place: x.data.club.place, opts: options(x).filter((o) => !w.includes(o.i)).map((o) => ({ t: o.t, w: o.w })) }); }

function patch(d) {
  const bad = (m) => { throw new Error(m); }, title = d.title.replace(/\s+/g, ' ').trim(), opts = d.opts.map((o) => ({ ...o, t: o.t.replace(/\s+/g, ' ').trim() })).filter((o) => o.t || o.old);
  if (!title) bad('先寫要投什麼。'); if (opts.length < 2 && !d.add) bad('至少要兩個選項。');
  const same = opts.find((o, i) => opts.findIndex((q) => q.t.toLowerCase() === o.t.toLowerCase()) !== i && !o.off); if (same) bad('「' + same.t + '」寫了兩次。');
  const end = d.left === 'own' ? join(d.own, here()) : d.left ? Date.now() + d.left : null; if (d.left === 'own' && end < Date.now() + 6e4 && !d.id) bad('截止的時間要在之後。');
  const at = d.club ? join(d.at, d.tz) : null; if (d.club && at < Date.now() + 6e4) bad('一起看的時間要在之後。');
  return { title, body: d.body.trim(), data: { options: opts.map((o) => ({ t: o.t, ...(o.w && { w: o.w }), ...(o.off && { off: true }) })), many: d.way !== 'one' || null, rank: d.way === 'rank' || null, secret: d.secret || null, add: d.add || null, until: end ? new Date(end).toISOString() : null, club: d.club ? { at: new Date(at).toISOString(), len: d.len, place: d.place.trim() || null, tz: d.tz } : null } };
}

/** 從觀影清單、共同坑單裡有人想看的挑幾部；had＝已經在選項裡的片名（小寫）。回傳 [{ t, w }] 或 null */
async function films(app, had) {
  const s = new MiniStore(app.room.id, 'watch'), lib = new MiniStore(app.room.id, 'library');
  try { await Promise.all([s.open(), lib.open()]); } catch (e) { app.stage.fail(e); return null; }
  const all = s.list('film', { where: (x) => !['done', 'drop'].includes(x.state) && !had.has(x.title.toLowerCase()) }), has = new Set([...had, ...all.map((x) => x.title.toLowerCase())]), S = shelf(lib.list('work'), app.room.people.map((p) => p.id)); s.close(); lib.close();
  for (const w of new Set([...S.want, ...S.wants])) if (SHOWS(w) && !has.has(w.title.toLowerCase())) all.push({ id: 'l:' + w.id, title: w.title });
  if (!all.length) { app.stage.toast(had.size ? '清單裡的都加了' : '觀影清單還是空的'); return null; }
  let on = []; const l = app.stage.sheet({ title: '從清單挑', body: () => chips(all.slice(0, 80).map((x) => [x.id, x.title]), on, (v) => { on = v; l.redraw(); foot(); }, { multi: true, max: 20 }) });
  const foot = () => l.foot(btn(on.length ? '加 ' + on.length + ' 部' : '先選片子', () => l.close(on.map((id) => { const x = all.find((q) => q.id === id); return { t: x.title.slice(0, 60), ...(!id.startsWith('l:') && { w: id }) }; })), { kind: 'main', disabled: !on.length })); foot();
  return (await l.done) || null;
}

export async function form(app, d) {
  const first = JSON.stringify(d), voted = !!d.was && ((d.was.marks || []).some((m) => m.k === 'vote') || d.was.hush?.vote?.n > 0);
  const v = app.stage.push((v) => {
    v.title(d.id ? '修改投票' : '發起投票'); const draw = () => v.redraw();
    v.guard(async () => JSON.stringify(d) === first || app.stage.confirm({ title: '不發起了？', text: '剛剛填的不會留下。', ok: '不留', cancel: '繼續填' }));
    v.draw(() => h('div.mpoll-form',
      !d.id && segmented([[false, '一般投票'], [true, '每週觀影會']], d.club, (c) => { const f = fresh(c); d.club = c; if (!d.title || d.title === '這週看哪一部') d.title = f.title; d.add = f.add; draw(); }, { label: '哪一種', name: 'mpoll' }),
      field(d.club ? '名稱' : '要投什麼', input({ value: d.title, max: 60, placeholder: '晚餐吃什麼', oninput: (t) => { d.title = t; } })),
      h('div.so-fld', { key: 'opts' }, h('div.lb', h('span', d.club ? '片子' : '選項')), d.opts.map((o, i) => (o.off ? null : h('div.mpoll-in', { key: 'o' + i }, input({ value: o.t, max: 60, placeholder: d.club ? '片名' : '選項 ' + (i + 1), label: '選項 ' + (i + 1), disabled: voted && o.old, oninput: (t) => { o.t = t; delete o.w; }, enter: 'next', onenter: (t, e) => { if (i === d.opts.length - 1 && t && d.opts.length < 30) { d.opts.push({ t: '' }); v.redraw.now(); } e.currentTarget.closest('.mpoll-in').nextElementSibling?.querySelector('input')?.focus(); } }),
        (d.opts.filter((q) => !q.off).length > 2 || d.add) && !(voted && o.old) && iconBtn('x', '拿掉選項 ' + (i + 1), () => { d.opts.splice(i, 1); draw(); })))),
        h('div.mpoll-links', d.opts.length < 30 && h('button.mcal-more', { key: 'add', onclick: () => { d.opts.push({ t: '' }); v.redraw.now(); v.body.querySelector('.mpoll-in:nth-last-of-type(2) input, .mpoll-in:last-of-type input')?.focus(); } }, icon('plus'), d.club ? '加一部' : '加選項'),
          d.club && h('button.mcal-more', { key: 'watch', onclick: async () => { const has = new Set(d.opts.map((o) => o.t.trim().toLowerCase()).filter(Boolean)), got = await films(app, has); if (!got || !v.alive) return; d.opts = [...d.opts.filter((o) => o.t || o.old), ...got.filter((o) => !has.has(o.t.toLowerCase()))].slice(0, 30); draw(); } }, icon('film'), '從清單挑'))),
      d.club && field('一起看的時間', whenInputs('一起看', d.at, (n) => { d.at = n; draw(); })),
      d.club && field('片長', select([[90, '1 小時 30 分'], [120, '2 小時'], [150, '2 小時 30 分'], [180, '3 小時'], [240, '4 小時']], d.len, (n) => { d.len = +n; }, { label: '片長' })),
      !voted && field('怎麼投', segmented([['one', '單選'], ['many', '多選'], ['rank', '排序']], d.way, (w) => { d.way = w; draw(); }, { label: '怎麼投', name: 'mpoll-way' })),
      field('截止', chips(LEFT, d.left, (n) => { d.left = n; draw(); }, { label: '截止' })),
      d.left === 'own' && field(null, whenInputs('截止', d.own, (n) => { d.own = n; draw(); })),
      h('div.so-list', !voted && switchRow({ title: '匿名', sub: d.secret ? '看不到誰投了什麼' : '', on: d.secret, onchange: (on) => { d.secret = on; draw(); } }), switchRow({ title: '大家可加選項', on: d.add, onchange: (on) => { d.add = on; draw(); } }), !d.id && switchRow({ title: '發到聊天', on: d.share, onchange: (on) => { d.share = on; } })),
      field('說明', area({ value: d.body, max: 1000, rows: 2, placeholder: '補充一句', oninput: (t) => { d.body = t; } }))));
    v.foot(btn(d.id ? '儲存' : '發起', app.stage.run(async () => {
      try {
        const p = patch(d); let x;
        if (d.id) x = await app.store.save(d.id, p); else { x = await app.store.add('poll', { ...p, pos: -Date.now() / 1000 }); if (d.share) await app.share(x).catch((e) => app.stage.fail(e)); }
        v.guard(null); v.close(x);
      } catch (e) { oops(app, draw)(e); }
    }), { kind: 'main' }));
  });
  return (await v.done) || null;
}
