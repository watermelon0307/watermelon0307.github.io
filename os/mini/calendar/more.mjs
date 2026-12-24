// 共同日程的其他事：一整年、顯示哪些、生日與紀念日、手機行事曆的匯入匯出、每個月的照片。
import { h, svg, btn, iconBtn, textBtn, row, list, switchRow, section, field, input, chips, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { pick, readText, save, shrink, putBlob, dropBlob } from '../../social/media.mjs';
import { crop } from '../../social/crop.mjs';
import { pack } from './event.mjs';
import { plus, isKey } from './days.mjs';
import { read, write } from './ics.mjs';

const two = (n) => String(n).padStart(2, '0');
/** 面板跟著資料重畫，關掉就不聽了 */
const follow = (cal, l) => { const off = cal.s.on(() => l.redraw()); l.done.then(off); return l; };

// ---------- 一整年 ----------
// 十二張小月曆：有事的日子是實心點，今天是紅的
export function openYear(cal, then) {
  let y = +cal.month.slice(0, 4); const now = cal.today;
  const dots = (m) => {
    const grid = time.monthGrid(y, m).filter((d) => d.in), off = new Date(y, m, 1).getDay(), busy = new Set(); let a = '', b = '', c = '';
    for (const o of cal.span(grid[0].key, grid.at(-1).key)) if (o.x.state !== 'canceled') for (let k = o.from; k <= o.to; k = plus(k, 1)) busy.add(k);
    for (const d of grid) { const i = off + d.day - 1, dot = `M${(i % 7) * 8 + 4} ${Math.floor(i / 7) * 8 + 4}h.01`; if (d.key === now) c = dot; else if (busy.has(d.key)) b += dot; else a += dot; }
    return [svg('svg', { viewBox: '0 0 56 48', 'aria-hidden': 'true', 'data-so': '' }, svg('path.a', { d: a }), svg('path.b', { d: b }), svg('path.c', { d: c })), busy.size];
  };
  const l = follow(cal, cal.app.stage.sheet({ title: '一整年', body: () => h('div.cal-year',
    h('div.cal-pm', iconBtn('chevron-left', '前一年', () => { y--; l.redraw(); }), h('b', y + ' 年'), iconBtn('chevron-right', '後一年', () => { y++; l.redraw(); })),
    h('div.cal-months', Array.from({ length: 12 }, (_, m) => { const k = y + '-' + two(m + 1), [art, n] = dots(m); return h('button', { key: m, 'aria-pressed': k === cal.month, 'aria-label': y + ' 年 ' + (m + 1) + ' 月' + (n ? '，' + n + ' 天有事' : ''), onclick: () => { l.close(); then(k); } }, h('b', String(m + 1)), art); }))) }));
  return l;
}

// ---------- 顯示哪些 ----------
export function openShow(cal) {
  const { app } = cal, set = (k) => (on) => { cal.show = { ...cal.show, [k]: on }; prefs.set('mini.calendar', cal.show); cal.changed(); };
  return app.stage.sheet({ title: '月曆上顯示', body: () => [
    list(switchRow({ key: 'lunar', title: '農曆與節氣', on: cal.show.lunar, onchange: set('lunar') }),
      switchRow({ key: 'days', title: '生日與紀念日', on: cal.show.days, onchange: set('days') }),
      !app.room.direct && switchRow({ key: 'plans', title: '揪團約時間', sub: '在群組裡揪的團，點了到那裡改', on: cal.show.plans, onchange: set('plans') }),
      switchRow({ key: 'mine', title: '我在別處的行程', sub: '別的聊天室的活動和分給我的待辦，只有你看得到', on: cal.show.mine, onchange: set('mine') })),
    h('p.so-note', '只改你自己看到的，別人的月曆不變。')
  ] });
}

// ---------- 生日與紀念日：每個人只能填自己的 ----------
export function openDays(cal) {
  const { app, s } = cal, stage = app.stage;
  const l = follow(cal, stage.sheet({ title: '生日與紀念日', body: () => {
    const all = s.list('day'), mine = all.filter((x) => x.author === app.me), rest = all.filter((x) => x.author !== app.me).sort((a, b) => (time.yearly(a.data.day)?.days ?? 999) - (time.yearly(b.data.day)?.days ?? 999)), md = (x) => { const [, y, m, d] = /^(?:(\d{4})-)?(\d{2})-(\d{2})$/.exec(x.data.day || '') || []; return m ? (y ? y + ' 年 ' : '') + +m + ' 月 ' + +d + ' 日' : ''; };
    const soon = (x) => { const n = time.yearly(x.data.day)?.days; return n === 0 ? '今天' : n != null ? '還有 ' + n + ' 天' : ''; };
    return [
      section('我的', mine.length ? list(mine.map((x) => row({ key: x.id, icon: x.title === '生日' ? 'cake' : 'heart', tone: x.title === '生日' ? 't3' : 't1', title: x.title, sub: md(x), value: soon(x), onclick: () => editDay(x) }))) : h('p.so-lead', '填了，' + (app.room.direct ? '對方' : '群組裡的人') + '的月曆上就會有。不想讓人知道就不用填。'),
        h('div', { style: { marginTop: '14px' } }, btn(mine.length ? '再加一個' : '加我的生日', () => editDay(null, mine.length ? '' : '生日'), { kind: 'soft', icon: 'plus', block: true }))),
      rest.length ? section('大家的', list(rest.map((x) => row({ key: x.id, person: app.room.person(x.author), title: app.room.nameOf(x.author) + '的' + x.title, sub: md(x), value: soon(x) })))) : null
    ];
  } }));
  const editDay = (x, title = '') => {
    const f = { title: x?.title ?? title, day: x ? (/^\d{4}/.test(x.data.day) ? x.data.day : new Date().getFullYear() + '-' + x.data.day) : '', year: !!x && /^\d{4}/.test(x.data.day) }; let kind = f.title === '生日' || !f.title ? '生日' : '';
    if (!f.title && !x) kind = '生日';
    const m = stage.sheet({ title: x ? '改這一天' : '加一天', body: () => [
      chips([['生日', '生日'], ['', '紀念日']], kind, (k) => { kind = k; if (k) f.title = k; else if (f.title === '生日') f.title = ''; m.redraw(); }, { key: 'k', label: '哪一種' }),
      kind ? null : field('叫什麼', input({ value: f.title, max: 20, placeholder: '例如：認識的那天', oninput: (t) => { f.title = t; } }), { key: 't' }),
      field('哪一天', input({ type: 'date', value: f.day, onchange: (d) => { f.day = d; } }), { key: 'd' }),
      list(switchRow({ key: 'y', title: '讓大家看到是哪一年', sub: kind ? '關掉的話，伺服器也不會存你的出生年' : '打開之後，會寫這是第幾年', on: f.year, onchange: (b) => { f.year = b; } }))
    ], foot: () => [x && btn(null, () => { m.close(); s.drop(x.id).then(() => app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(x.id).catch((e) => stage.fail(e)) } }), (e) => stage.fail(e)); }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn('儲存', app.run(async () => {
      const title = (kind || f.title).replace(/\s+/g, ' ').trim(); if (!title) throw new Error('寫一下這是什麼日子。'); if (!isKey(f.day)) throw new Error('選一下是哪一天。');
      const patch = { title, data: { day: f.year ? f.day : f.day.slice(5) } }; if (x) await s.save(x.id, patch); else await s.add('day', patch); m.close();
    }), { kind: 'main' })] });
  };
  return l;
}

// ---------- 手機的行事曆 ----------
export async function exportFile(cal, items = null) {
  const all = items || cal.s.list('event', { where: (x) => x.due && x.state === '' }); if (!all.length) { cal.app.toast('還沒有可以匯出的活動'); return; }
  await save(write(all, '共同日程'), (all.length === 1 ? (all[0].title || '活動').replace(/[\\/:*?"<>|]/g, '').slice(0, 40) : '共同日程') + '.ics', 'text/calendar');
}
export async function importFile(cal) {
  const { app, s } = cal, [file] = await pick({ accept: '.ics,text/calendar' }); if (!file) return;
  const all = read(await readText(file)), today = cal.today, key = (r) => (r.allDay ? r.start : time.dayKey(r.start)), late = (r) => (r.repeat ? !!r.stop && r.stop < today : (r.allDay ? r.end : time.dayKey(r.end)) < today);
  // 已經有的（同名、同時間）不重複放
  const have = new Set(s.list('event').map((x) => x.title + '|' + (x.data.allDay ? x.data.start : x.due))), dup = (r) => have.has(r.title + '|' + (r.allDay ? r.start : r.start)), rows = all.map((r, i) => ({ r, i, old: late(r), dup: dup(r) }));
  let on = new Set(rows.filter((x) => !x.old && !x.dup).slice(0, 200).map((x) => x.i)), past = !on.size, most = 60, step = 0;
  const REP = { day: '每天', week: '每週', week2: '每兩週', month: '每月', year: '每年' };
  const l = app.stage.sheet({ title: '從檔案匯入', full: true, body: () => {
    const show = rows.filter((x) => past || !x.old), old = rows.filter((x) => x.old).length;
    return [
      h('div.cal-imp', { key: 'top' }, h('p', show.length + ' 個活動，選了 ' + on.size + ' 個'), textBtn(on.size ? '全部不選' : '全選', () => { on = on.size ? new Set() : new Set(show.filter((x) => !x.dup).slice(0, 200).map((x) => x.i)); l.redraw(); foot(); })),
      list(show.slice(0, most).map(({ r, i, dup: d }) => row({ key: i, square: true, checked: on.has(i), title: r.title, sub: [time.date(r.allDay ? time.fromKey(r.start) : r.start) + (r.allDay ? '' : ' ' + time.clock(r.start)), r.repeat ? REP[r.repeat] : '', r.why || (d ? '這裡已經有了' : r.place)].filter(Boolean).join('，'), wrap: true, onclick: () => { if (on.has(i)) on.delete(i); else if (on.size < 200) on.add(i); else app.toast('一次最多放 200 個'); l.redraw(); foot(); } }))),
      show.length > most && btn('再看 ' + Math.min(60, show.length - most) + ' 個', () => { most += 60; l.redraw(); }, { kind: 'text', block: true }),
      !past && old > 0 && btn('也列出過去的 ' + old + ' 個', () => { past = true; l.redraw(); }, { kind: 'text', block: true })
    ];
  } });
  const go = app.run(async () => {
    const list_ = rows.filter((x) => on.has(x.i)).map((x) => x.r), made = []; let bad = null; step = 1;
    // 一次送四個；中途斷線就停在那裡，已經放進去的留著
    for (let i = 0; i < list_.length && !bad; i += 4) { foot(i + '/' + list_.length); await Promise.all(list_.slice(i, i + 4).map(async (r) => { const p = pack({ title: r.title, allDay: r.allDay, day: r.start, last: r.end, start: r.start, end: r.end }), x = s.add('event', { ...p, body: r.body, data: { ...p.data, tz: r.tz, place: r.place || null, repeat: r.repeat || null, stop: r.stop || null, ...Object.fromEntries(r.skip.slice(-60).map((k) => ['x' + k, 1])) } }); try { await x; made.push(x.id); } catch (e) { bad = e; } })); }
    step = 0; if (bad && !made.length) { foot(); throw bad; }
    l.close(); if (made.length && list_[0]) cal.go(key(list_[0]));
    app.toast((bad ? '只放進 ' : '放進 ') + made.length + ' 個活動', { action: { label: '復原', run: () => Promise.all(made.map((id) => s.drop(id))).then(() => app.toast('都拿掉了'), (e) => app.stage.fail(e)) }, ms: 9000 });
  });
  const foot = (text) => l.foot(btn(text ? '放進去 ' + text : '放進 ' + on.size + ' 個', go, { kind: 'main', disabled: !on.size || !!step }));
  foot(); return l;
}

// ---------- 這個月的照片 ----------
export function coverMenu(cal) {
  const { app, s } = cal, x = s.list('cover', { where: (c) => c.slot === cal.month })[0], name = +cal.month.slice(5) + ' 月', fail = (e) => app.stage.fail(e);
  const put = async () => {
    const [file] = await pick({}); if (!file) return; const data = await crop(app.stage, file, { title: name + '的照片', ratio: 2, round: false, side: 1280 }); if (!data) return;
    const id = await putBlob(app.room.id, (await shrink(data, { side: 1280 })).data, name), old = x?.data.pic;
    if (x) await s.save(x.id, { data: { pic: id } }, { force: true }); else await s.add('cover', { slot: cal.month, title: name, data: { pic: id } });
    if (old) dropBlob(old).catch(() => {});   // 別人放的刪不掉就算了，伺服器會清沒人用的
  };
  return [{ icon: x ? 'image' : 'image-plus', label: x ? '換 ' + name + '的照片' : '放 ' + name + '的照片', run: () => put().catch(fail) },
    x && { icon: 'trash', label: '拿掉照片', run: () => s.drop(x.id).then(() => app.toast('拿掉了', { action: { label: '復原', run: () => s.restore(x.id).catch(fail) } }), fail) }];
}
