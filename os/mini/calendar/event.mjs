// 共同日程裡的一個活動：撕下來的那一頁日曆、圈出有空的日子、新增與修改。
import { h, svg, icon, btn, iconBtn, textBtn, avatar, avatars, area, input, select, field, chips, segmented, stepper, empty, toggle, copy, time, tone } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { go } from '../../social/go.mjs';
import { pickPeople } from '../parts.mjs';
import { marks, myMark } from '../store.mjs';
import { base, times, onDay, plus, gap, almanac, ganzhi, isKey } from './days.mjs';

export const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;
const two = (n) => String(n).padStart(2, '0'), flat = (k) => k.replaceAll('-', ''), iso = (t) => new Date(t).toISOString(), min = (t) => Math.round(t / 6e4);
const dow = (k) => new Date(Date.parse(k)).getUTCDay(), wday = (k) => '星期' + '日一二三四五六'[dow(k)], md = (k) => +k.slice(5, 7) + ' 月 ' + +k.slice(8) + ' 日';
const at = (k, t) => time.fromInput(k + 'T' + (t || '00:00'));
const EVERY = [['', '不重複'], ['day', '每天'], ['week', '每週'], ['week2', '每兩週'], ['month', '每月'], ['year', '每年']];
const LONG = [[30, '半小時'], [60, '1 小時'], [90, '1 個半小時'], [120, '2 小時'], [180, '3 小時'], [240, '4 小時'], [360, '6 小時'], [600, '一整天']];
const RING = [[0, '準時'], [10, '10 分鐘前'], [60, '1 小時前'], [180, '3 小時前'], [1440, '1 天前'], [10080, '1 週前']], RINGDAY = [[-540, '當天早上 9 點'], [240, '前一天晚上 8 點'], [9540, '一週前']];

// ---------- 兩邊都會用到的 ----------
/** 活動的顏色：挑過的那個，沒挑就是發起人的顏色 */
export const hue = (x) => (Number.isInteger(x.data.color) ? 't' + x.data.color % 8 : x.kind === 'event' ? tone(x.author) : 't7');
export const WORD = { yes: '能到', maybe: '再看', no: '不能' };
const SHAPE = { yes: 'M12 4a8 8 0 1 1-.01 0Z', maybe: 'M12 4.4 20.6 19.2H3.4Z', no: 'M5.2 5.2 18.8 18.8M18.8 5.2 5.2 18.8', ask: 'M12 4a8 8 0 1 1-.01 0Z' };
/** ○ △ ✕：約時間的時候大家本來就這樣畫；ask 是等著填的空圈 */
export const sign = (s, size = 20) => svg('svg.cal-sign', { viewBox: '0 0 24 24', class: s, style: { '--i': size + 'px' }, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: SHAPE[s] }));
/** 紅筆圈起來 */
export const ring = (cls) => svg('svg.cal-ring', { viewBox: '0 0 48 44', preserveAspectRatio: 'none', class: cls, 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M34 5.4C21.5 1.2 7.4 6.6 4.3 17.8 1.2 29.2 9.6 40.2 22.8 41.2 36.2 42.2 45.6 33.4 44.7 21.6 43.9 11 33.4 4.4 19.6 5.6' }));
/** 這個人對這一次的回答：{ s, stale, n, t }；圈過這個時段也算能到；沒回答是 null */
export function answer(x, pid, o) {
  const m = marks(x, 'join').find((k) => k.p === pid)?.v; if (m) { const s = m.x?.[flat(o.on)] ?? m.s; return s ? { s, stale: !!m.stale, n: s === 'yes' ? m.n || 0 : 0, t: m.t || '' } : null; }
  return marks(x, 'free').find((k) => k.p === pid)?.v.y?.includes(min(o.start)) ? { s: 'yes', stale: false, n: 0, t: '' } : null;
}
/** 14:00 到 16:00、整天、1 月 9 日到 12 日 */
export function said(o, long = false) {
  const many = o.to > o.from, a = time.clock(o.start), b = time.clock(o.end);
  if (o.all) return many ? md(o.from) + '到 ' + (o.to.slice(0, 7) === o.from.slice(0, 7) ? +o.to.slice(8) + ' 日' : md(o.to)) + '，' + (gap(o.from, o.to) + 1) + ' 天' : '整天';
  return o.end <= o.start ? a : time.dayKey(o.start) === time.dayKey(o.end) || !many ? a + ' 到 ' + b : long ? md(o.from) + ' ' + a + ' 到 ' + md(time.dayKey(o.end)) + ' ' + b : a + ' 到 ' + md(time.dayKey(o.end)) + ' ' + b;
}
const again = (x) => { const d = x.data, b = base(x); return (d.repeat === 'week' || d.repeat === 'week2' ? (d.repeat === 'week2' ? '每兩週的' : '每') + wday(b.from) : d.repeat === 'month' ? '每月 ' + +b.from.slice(8) + ' 日' : d.repeat === 'year' ? '每年 ' + md(b.from) : '每天') + (isKey(d.stop) ? '，到 ' + time.date(time.fromKey(d.stop)) + '為止' : ''); };
const rings = (x) => [...RING, ...RINGDAY].filter(([m]) => x.data.remind?.includes(m)).map(([, t]) => t).join('、');
/** 一句話、匯入、表單 → 存起來的樣子 */
export const pack = (r) => ({ title: r.title, due: r.allDay ? time.fromKey(r.day) : r.start, data: { tz: ZONE, allDay: r.allDay || null, start: r.allDay ? r.day : iso(r.start), end: r.allDay ? (r.last > r.day ? r.last : null) : iso(Math.max(r.end, r.start)) } });
/** 新增：發起的人自己算能到 */
export async function put(cal, patch) { const p = cal.s.add('event', patch); if (!patch.state) cal.s.mark(p.id, 'join', { s: 'yes' }).catch(() => {}); return p; }

// ---------- 一個活動 ----------
export function openEvent(cal, id, on = null) {
  const { app, s } = cal, stage = app.stage; let day = on, every = null;
  return app.page((v) => {
    v.el.classList.add('cal-view'); v.title('活動', { sub: app.room.title });
    v.draw(() => {
      const x = s.get(id);
      if (x?.kind !== 'event') { v.right(); v.foot(); return empty({ icon: 'calendar', title: '這個活動不在了', text: '發起的人可能把它刪掉了。', action: { label: '看月曆', kind: 'ghost', onclick: () => v.close() } }); }
      v.right(iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, menu(x))));
      return x.state === 'find' ? finding(x) : leaf(x);
    });
    const fail = (e) => stage.fail(e);

    // 撕下來的那一頁
    const leaf = (x) => {
      const o = onDay(x, day, s.now()), k = o.from, al = almanac(k), l = al.lunar, off = x.state === 'canceled', over = (o.all ? o.end : Math.max(o.end, o.start + 6e4)) <= s.now(), mine = answer(x, app.me, o), asked = cal.asked(x), me = asked.some((p) => p.id === app.me);
      day = o.on; every ??= !mine;
      const near = x.data.repeat ? times(x, plus(o.on, -380), plus(o.on, 380), 900) : [], i = near.findIndex((q) => q.on === o.on), step = (n, glyph, label) => (near.length > 1 ? iconBtn(glyph, label, () => { day = near[i + n].on; v.redraw(); }, { disabled: !near[i + n] }) : null);
      v.foot(off || over || !me ? null : h('div.cal-foot',
        x.data.repeat && segmented([[false, '這一次'], [true, '每一次']], !!every, (b) => { every = b; v.redraw(); }, { label: '回覆這一次還是每一次' }),
        h('div.cal-reply', { role: 'radiogroup', 'aria-label': '能不能到' }, ['yes', 'maybe', 'no'].map((a) => h('button', { key: a, class: 'cal-r-' + a, role: 'radio', 'aria-checked': mine?.s === a && !mine.stale, onclick: () => reply(x, o, { s: a }) }, sign(a, 21), h('span', WORD[a]))))));
      const clash = !off && !over ? cal.clash(o) : [];
      return h('div.cal-one',
        h('div.cal-leafbox', { key: 'leaf' }, h('article.cal-leaf', { class: [(al.red || dow(k) === 0) && 'red', dow(k) === 6 && 'sat', off && 'off'] },
          h('header', h('span', +k.slice(0, 4) + ' 年 ' + +k.slice(5, 7) + ' 月'), l && h('span', ganzhi(l.year) + l.full)),
          h('div.cal-big', step(-1, 'chevron-left', '上一次'), h('b', { key: k, class: near.length > 1 && 'mid' }, String(+k.slice(8))), step(1, 'chevron-right', '下一次')),
          h('p.cal-wd', h('b', wday(k)), (al.name || o.to > o.from) && h('span', [al.name, o.to > o.from && '到 ' + md(o.to) + ' ' + wday(o.to)].filter(Boolean).join('，'))),
          h('div.cal-suit', { class: hue(x) }, h('i', { 'aria-hidden': 'true' }, off ? '休' : '宜'), h('div', h('h2', { 'data-no-hans': '' }, x.title || '活動'), h('p', off ? '取消了' : said(o, true)))))),
        h('div.cal-side', { key: 'side' },
          mine?.stale && !over && !off && h('p.cal-note.bad', { key: 'stale', role: 'status' }, icon('circle-alert', 17), h('span', '時間或地點改了，再確認一次')),
          clash.length > 0 && h('p.cal-note', { key: 'clash' }, icon('clock', 17), h('span', '那段時間你有「' + clash[0].x.title + '」' + (clash.length > 1 ? '等 ' + clash.length + ' 件事' : ''), clash[0].x.name && h('small', '在' + clash[0].x.name + '，只有你看得到這一行'))),
          h('dl.cal-info', { key: 'info' },
            x.data.place && [h('dt', '地點'), h('dd', h('button', { onclick: async () => { if (await copy(x.data.place)) app.toast('複製好了'); }, 'aria-label': '複製地點：' + x.data.place }, h('span', { 'data-no-hans': '' }, x.data.place), icon('copy', 16)))],
            x.data.repeat && [h('dt', '重複'), h('dd', again(x))],
            x.data.remind?.length ? [h('dt', '提醒'), h('dd', rings(x))] : null,
            x.body && [h('dt', '備註'), h('dd.pre', { 'data-no-hans': '' }, x.body)],
            [h('dt', '發起'), h('dd', x.author === app.me ? '我' : app.room.nameOf(x.author), h('small', time.ago(x.made)))]),
          people(x, o, asked, mine, over || off)));
    };
    const people = (x, o, asked, mine, closed) => {
      const got = new Map(asked.map((p) => [p.id, answer(x, p.id, o)])), of = (f) => asked.filter((p) => f(got.get(p.id))), rest = of((g) => !g), stale = of((g) => g?.stale), says = asked.filter((p) => got.get(p.id)?.t);
      const face = (p) => h('span.cal-face', { key: p.id }, avatar(p, 40), h('small.so-clip', { 'data-no-hans': '' }, p.me ? '我' : app.room.nameOf(p.id)), got.get(p.id)?.n ? h('small.n', '多帶 ' + got.get(p.id).n + ' 人') : null);
      const group = (key, lead, label, who, extra = 0) => h('div.cal-group', { key, class: [key, !who.length && 'none'] }, h('div.k', lead, h('b', String(who.length + extra)), h('small', label)), who.length > 0 && h('div.f', who.map(face)));
      return h('section.cal-who', { key: 'who' }, h('header', h('h3', closed ? '那天的回覆' : '誰會到'), mine && mine.s !== 'no' && !closed && textBtn(mine.t || mine.n ? '改一下' : '帶人或留話', () => extra(x, o, mine))),
        ['yes', 'maybe', 'no'].map((a) => { const w = of((g) => g?.s === a && !g.stale); return (a === 'yes' || w.length > 0) && group(a, sign(a, 18), WORD[a], w, w.reduce((n, p) => n + got.get(p.id).n, 0)); }),
        stale.length > 0 && group('stale', icon('refresh', 18), closed ? '沒再確認' : '要再確認', stale), rest.length > 0 && group('rest', h('i.cal-dash'), closed ? '沒有回' : '還沒回', rest),
        says.length > 0 && h('ul.cal-says', { key: 'says' }, says.map((p) => h('li', { key: p.id }, avatar(p, 28), h('p', { 'data-no-hans': '' }, h('b', p.me ? '我' : app.room.nameOf(p.id)), got.get(p.id).t)))));
    };
    const reply = async (x, o, more) => {
      const v0 = { ...(myMark(x, 'join') || {}) }, { s: a, ...rest } = more, one = x.data.repeat && !every; delete v0.stale; Object.assign(v0, rest);
      if (a && one) v0.x = Object.fromEntries([...Object.entries(v0.x || {}).filter(([k]) => k >= flat(plus(cal.today, -7)) && k !== flat(o.on)).slice(-11), [flat(o.on), a]]);
      else if (a) { v0.s = a; if (x.data.repeat) delete v0.x; }
      if (!v0.n) delete v0.n; if (!v0.t) delete v0.t;
      try { await s.mark(x.id, 'join', v0); } catch (e) { fail(e); }
    };
    const extra = (x, o, mine) => {
      const f = { n: mine.n || 0, t: mine.t || '' }, l = stage.sheet({ title: '帶人或留話', body: () => [
        h('div.cal-line2', { key: 'n' }, h('span', '我會多帶幾個人'), stepper(f.n, (n) => { f.n = n; l.redraw(); }, { max: 20, label: '多帶幾個人' })),
        field('一句話', input({ value: f.t, max: 40, placeholder: '例如：會晚到半小時', oninput: (t) => { f.t = t; } }), { key: 't' })
      ], foot: () => [btn('好了', () => { l.close(); reply(x, o, { n: f.n, t: f.t.replace(/\s+/g, ' ').trim() }); }, { kind: 'main' })] });
    };

    // 時間還沒定：一張一張小日曆，有空就圈起來
    const finding = (x) => {
      const slots = (x.data.slots || []).map((t) => Date.parse(t)).filter((t) => t > 0).sort((a, b) => a - b), long = (x.data.len || 60) * 6e4, asked = cal.asked(x), got = new Map(asked.map((p) => [p.id, marks(x, 'free').find((m) => m.p === p.id)?.v])), mine = got.get(app.me), may = cal.may(x);
      const can = (t) => asked.filter((p) => got.get(p.id)?.y?.includes(min(t))), said_ = asked.filter((p) => got.get(p.id)), most = Math.max(0, ...slots.map((t) => can(t).length)), best = most ? slots.find((t) => can(t).length === most) : null, tie = slots.filter((t) => can(t).length === most).length;
      const send = (y) => s.mark(x.id, 'free', { y: slots.map(min).filter((t) => y.has(t)), n: slots.map(min).filter((t) => !y.has(t)) }).catch(fail), tap = (t) => { const y = new Set(mine?.y || []); if (!y.delete(min(t))) y.add(min(t)); send(y); };
      const settle = async (t) => { await s.save(x.id, { state: '', due: t, data: { start: iso(t), end: iso(t + long), allDay: null, slots: null, len: null, tz: ZONE } }); day = null; every = null; s.mark(x.id, 'join', { s: 'yes' }).catch(() => {}); app.toast('定在 ' + time.date(t) + ' ' + time.clock(t), { action: { label: '發到聊天', run: () => app.share(s.get(x.id)).catch(fail) } }); };
      const other = async () => { const t = await stage.choose({ title: '定在哪個時間', items: slots.map((t) => ({ id: t, icon: 'calendar', title: time.date(t) + ' ' + time.weekday(t) + ' ' + time.clock(t), sub: can(t).length + ' 個人可以' })) }); if (t) { try { await settle(t); } catch (e) { fail(e); } } };
      const me = asked.some((p) => p.id === app.me), none = mine && !mine.y?.length;
      v.foot(may && slots.length ? [btn('選別的', other, { class: 'fit' }), btn(best ? '定在 ' + (new Date(best).getMonth() + 1) + ' 月 ' + new Date(best).getDate() + ' 日 ' + time.clock(best) : '決定時間', app.run(() => (best ? settle(best) : other())), { kind: 'main' })] : me && slots.length ? btn(none ? '都不行，已經告訴大家' : '這些時間都不行', () => send(new Set()), { disabled: none }) : null);
      return h('div.cal-find', { class: hue(x) },
        h('header', h('p', '時間還沒定，' + (LONG.find(([m]) => m === x.data.len)?.[1] || time.span(long))), h('h2', { 'data-no-hans': '' }, x.title || '活動'), x.data.place && h('p', { 'data-no-hans': '' }, x.data.place), x.body && h('p.pre', { 'data-no-hans': '' }, x.body)),
        h('div.cal-findbar', { key: 'bar' }, h('span', me ? (mine ? '圈好了，隨時可以改' : '有空的日子圈起來') : '這次沒有問你'), h('span', said_.length === asked.length ? '大家都選好了' : '還有 ' + (asked.length - said_.length) + ' 個人沒選')),
        slots.length ? h('div.cal-leaves', { key: 'slots' }, slots.map((t) => {
          const d = new Date(t), k = time.dayKey(t), w = can(t), on = !!mine?.y?.includes(min(t)), top = most > 0 && w.length === most && most > 1 && tie < slots.length, busy = cal.clash({ x, start: t, end: t + long, from: k, to: k });
          return h('button.cal-mini', { key: t, class: [d.getDay() === 0 && 'red', d.getDay() === 6 && 'sat', top && 'top'], disabled: !me, 'aria-pressed': on, 'aria-label': time.date(t) + ' ' + time.weekday(t) + ' ' + time.clock(t) + '，' + w.length + ' 個人可以' + (on ? '，我可以' : ''), onclick: () => tap(t) },
            h('span.m', d.getMonth() + 1 + ' 月'), h('span.d', h('b', String(d.getDate())), on && ring('draw')), h('span.w', time.weekday(t) + ' ' + time.clock(t)),
            h('span.p', w.length ? avatars(w, 28, w.length === 4 ? 4 : 3) : null, h('small', w.length ? w.length + ' 人可以' : '還沒有人')), top && h('span.t', '最多人'), busy.length ? h('span.c.so-clip', '你有「' + busy[0].x.title + '」') : null);
        })) : empty({ small: true, title: '沒有可以選的時間', text: may ? '加幾個日子，大家才圈得出來。' : '等發起的人加幾個日子。', action: may ? { label: '加時間', onclick: () => editEvent(cal, x) } : null }));
    };

    // 右上角
    const menu = (x) => {
      const may = cal.may(x), find = x.state === 'find', off = x.state === 'canceled', o = find ? null : onDay(x, day, s.now());
      return [
        may && !off && { icon: 'pencil', label: find ? '改時間選項和內容' : '編輯', run: () => (x.data.repeat ? scope('改哪幾次', [['one', '只改這一次', md(o.from) + '，其他照舊'], ['all', '每一次都改']], (w) => editEvent(cal, x, { one: w === 'one' ? o : null })) : editEvent(cal, x)) },
        may && !find && !off && !x.data.repeat && { icon: 'users', label: '重新找時間', run: () => editEvent(cal, x, { find: true }) },
        { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) },
        !find && !off && { icon: 'download', label: '放進手機的行事曆', run: () => cal.out([x]).catch(fail) },
        { icon: 'copy', label: '複製一份', run: () => editEvent(cal, null, { copy: x, day: o?.from }) },
        may && '-',
        may && !find && (off ? { icon: 'undo', label: '照原來的辦', run: () => s.save(id, { state: '' }).then(() => app.toast('恢復了'), fail) } : { icon: 'x', label: x.data.repeat ? '整個取消' : '取消這個活動', sub: '留著，大家會收到通知', run: () => s.save(id, { state: 'canceled' }).then(() => app.toast('取消了', { action: { label: '復原', run: () => s.save(id, { state: '' }).catch(fail) } }), fail) }),
        may && { icon: 'trash', label: '刪除', bad: true, run: () => (x.data.repeat && !off ? scope('刪掉哪幾次', [['one', '只刪這一次', md(o.from)], ['rest', '這次和以後的'], ['all', '全部刪掉']], (w) => remove(x, o, w)) : remove(x, o, 'all')) }
      ];
    };
    const scope = async (title, items, then) => { const w = await stage.choose({ title, items: items.map(([k, t, sub]) => ({ id: k, title: t, sub })) }); if (w) then(w); };
    const remove = async (x, o, w) => {
      const undo = (label, run) => app.toast(label, { action: { label: '復原', run: () => run().catch(fail) } });
      try {
        if (w === 'one') { v.close(); await s.save(id, { data: { ['x' + o.on]: 1 } }); undo('這一次拿掉了', () => s.save(id, { data: { ['x' + o.on]: null } })); }
        else if (w === 'rest' && o.on > base(x).from) { const was = x.data.stop ?? null; v.close(); await s.save(id, { data: { stop: plus(o.on, -1) } }); undo('後面的都拿掉了', () => s.save(id, { data: { stop: was } })); }
        else { v.close(); await s.drop(id); undo('刪掉了', () => s.restore(id)); }
      } catch (e) { fail(e); }
    };
  });
}

// ---------- 新增、修改 ----------
const split = (a, b) => ({ d1: time.dayKey(a), t1: time.clock(a), d2: time.dayKey(b), t2: time.clock(b) });
/** o：{ day 哪一天、start end allDay last title 一句話解析出來的、one 只改這一次、copy 照這一個複製、find 找時間 } */
export function editEvent(cal, x = null, o = {}) {
  const { app, s } = cal, stage = app.stage, key = 'draft:mini.calendar.' + app.room.id, src = x || o.copy, today = cal.today, now = new Date(s.now());
  const first = (k) => { const d = new Date(time.fromKey(k)); d.setHours(k === today ? Math.min(22, now.getHours() + 1) : 14); return d.getTime(); };
  const f = { find: false, title: '', body: '', place: '', all: false, color: null, repeat: '', stop: '', remind: [60], who: null, slots: [], len: 120, ...split(first(o.day || today), first(o.day || today) + 72e5) };
  if (src) {
    const d = src.data, t = o.one || (src.state === 'find' ? null : o.copy && o.day ? onDay(src, null, s.now()) : { ...base(src) });
    Object.assign(f, { title: src.title, body: src.body, place: d.place || '', color: d.color ?? null, repeat: o.one ? '' : d.repeat || '', stop: o.one ? '' : d.stop || '', remind: [...(d.remind || [])], who: d.who || null, len: d.len || 120, find: src.state === 'find' || !!o.find, slots: (d.slots || []).map((z) => ({ k: time.dayKey(z), t: time.clock(z) })) });
    if (t) Object.assign(f, { all: !!t.all, ...(t.all ? { d1: t.from, d2: t.to } : split(t.start, t.end)) }, t.all ? null : { len: LONG.find(([m]) => m >= min(t.end - t.start))?.[0] || 120 });
    if (o.find && t && !f.slots.length && t.start > s.now()) f.slots = [{ k: f.d1, t: t.all ? '14:00' : f.t1 }];
  } else if (o.title || o.start || o.dated) Object.assign(f, { title: o.title || '', all: !!o.allDay && !!o.title }, o.start ? split(o.start, o.end) : { d1: o.day, d2: o.last || o.day }, o.allDay && o.title ? { remind: [-540] } : null);
  else { const old = prefs.peek(key); if (old?.title) Object.assign(f, old, o.day && o.day !== today ? { d1: o.day, d2: plus(o.day, Math.max(0, gap(old.d1, old.d2))) } : null); }
  if (o.find) f.find = true;
  const start = JSON.stringify(f); let saved = false, month = (f.slots[0]?.k || f.d1).slice(0, 7), err = '';
  return app.push((v) => {
    v.el.classList.add('cal-view'); v.title(x ? (o.one ? '改這一次' : '改活動') : '新的活動');
    // 新的活動：寫到一半離開，下次接著寫；改舊的：離開前問一聲
    v.guard(async () => { if (saved || JSON.stringify(f) === start) return true; if (!x) { if (f.title.trim()) { prefs.set(key, f); app.toast('草稿留著，下次接著寫'); } return true; } return stage.confirm({ title: '還沒有儲存', text: '現在離開，剛剛改的會不見。', ok: '不存了', cancel: '繼續改', danger: true }); });
    const put1 = (k, val) => { f[k] = val; v.redraw(); };
    const shift = (d, t) => { const a = at(f.d1, f.all ? '00:00' : f.t1), b = at(f.d2, f.all ? '00:00' : f.t2), n = at(d, f.all ? '00:00' : t); if (n == null) return; Object.assign(f, f.all ? { d1: d, d2: plus(d, Math.max(0, gap(f.d1, f.d2))) } : split(n, n + Math.max(0, b - a))); if (f.stop && f.stop < f.d1) f.stop = ''; v.redraw(); };
    v.draw(() => h('div.cal-form',
        h('div.cal-paper', { key: 'paper' }, h('div.cal-title', { key: 'title' }, h('span', { 'aria-hidden': 'true' }, '宜'), area({ value: f.title, max: 120, rows: 1, tall: 200, placeholder: '要做什麼', label: '要做什麼', oninput: (t) => { f.title = t.replace(/\n/g, ' '); if (err) { err = ''; v.redraw(); } } })),
        err && h('p.cal-err', { key: 'err', role: 'alert' }, err),
        !o.one && !(x && x.state !== 'find' && x.data.repeat) && segmented([[false, '時間定好了'], [true, '讓大家選']], f.find, (b) => put1('find', b), { key: 'mode', label: '時間' }),
        f.find ? h('div.cal-times', { key: 'len' }, h('div.cal-line2', h('span', '大概多久'), select(LONG, f.len, (n) => put1('len', +n), { label: '大概多久' }))) : times_()),
        f.find && h('div.cal-slots', { key: 'slots' }, picker()),
        field('地點', input({ value: f.place, max: 120, placeholder: '哪裡碰面', oninput: (t) => { f.place = t; } }), { key: 'place' }),
        field('備註', area({ value: f.body, max: 2000, rows: 2, placeholder: '要帶什麼、怎麼去', oninput: (t) => { f.body = t; } }), { key: 'body' }),
        h('div.so-fld', { key: 'color' }, h('div.lb', '顏色'), h('div.cal-inks', { role: 'radiogroup', 'aria-label': '顏色' }, [0, 1, 2, 3, 4, 5, 6, 7].map((n) => { const on = (f.color ?? +tone(x?.author || app.me).slice(1)) === n; return h('button', { key: n, class: 't' + n, role: 'radio', 'aria-checked': on, 'aria-label': ['藍', '黃', '綠', '粉', '紫', '橘', '青', '灰'][n], onclick: () => put1('color', n) }, h('i')); }))),
        h('div.so-fld', { key: 'ring' }, h('div.lb', '提醒'), chips(f.all && !f.find ? RINGDAY : RING, f.remind, (r) => put1('remind', r), { multi: true, max: 3, label: '提醒' }), h('p.hint', '用通知送到手機。', textBtn('通知設定', () => go(stage, 'notify')))),
        !app.room.direct && h('div.so-fld', { key: 'who' }, h('div.lb', '問誰'), chips([[false, '大家'], [true, '選幾個人']], !!f.who, (b) => put1('who', b ? [app.me] : null), { label: '問誰' }), f.who && h('div.cal-pick', pickPeople(app.room, f.who, (ids) => put1('who', ids))))));
    const times_ = () => h('div.cal-times', { key: 'times' },
      h('div.cal-line2', h('span', '整天'), toggle(f.all, (b) => { f.all = b; f.remind = b ? [-540] : [60]; v.redraw(); }, '整天')),
      h('div.cal-line2', h('label', { for: 'cal-d1' }, '開始'), h('span.two', input({ id: 'cal-d1', type: 'date', value: f.d1, label: '開始的日期', onchange: (d) => d && shift(d, f.t1) }), !f.all && input({ type: 'time', value: f.t1, label: '開始的時間', onchange: (t) => t && shift(f.d1, t) }))),
      h('div.cal-line2', h('label', { for: 'cal-d2' }, '結束'), h('span.two', input({ id: 'cal-d2', type: 'date', min: f.d1, value: f.d2, label: '結束的日期', onchange: (d) => d && put1('d2', d) }), !f.all && input({ type: 'time', value: f.t2, label: '結束的時間', onchange: (t) => t && put1('t2', t) }))),
      (f.all ? f.d2 < f.d1 : at(f.d2, f.t2) < at(f.d1, f.t1)) && h('p.cal-err', { role: 'alert' }, '結束比開始早，改一下。'),
      !o.one && h('div.cal-line2', h('span', '重複'), select(EVERY, f.repeat, (r) => put1('repeat', r), { label: '重複' })),
      f.repeat && h('div.cal-line2', h('label', { for: 'cal-stop' }, '到哪一天'), h('span.two', input({ id: 'cal-stop', type: 'date', min: f.d1, value: f.stop, label: '重複到哪一天', onchange: (d) => put1('stop', d) }), f.stop && iconBtn('x', '一直重複', () => put1('stop', '')))));
    // 點日子就多一個選項，時間再各自改
    const picker = () => {
      const [y, m] = month.split('-').map(Number), has = new Set(f.slots.map((z) => z.k)), full = f.slots.length >= 8, turn = (n) => { const d = new Date(Date.UTC(y, m - 1 + n, 1)); month = d.toISOString().slice(0, 7); v.redraw(); }, sort = () => f.slots.sort((a, b) => (a.k + a.t).localeCompare(b.k + b.t));
      return [
        h('div.cal-pm', { key: 'pm' }, iconBtn('chevron-left', '上個月', () => turn(-1), { disabled: month <= today.slice(0, 7) }), h('b', y + ' 年 ' + m + ' 月'), iconBtn('chevron-right', '下個月', () => turn(1))),
        h('div.cal-pg', { key: 'pg' }, [...'日一二三四五六'].map((c, i) => h('span', { key: 'w' + i, class: i === 0 ? 'red' : i === 6 && 'sat' }, c)), time.monthGrid(y, m - 1).map((d) => (d.in ? h('button', { key: d.key, 'aria-pressed': has.has(d.key), 'aria-label': md(d.key) + ' ' + wday(d.key), disabled: d.key < today || (full && !has.has(d.key)), onclick: () => { if (has.has(d.key)) f.slots = f.slots.filter((z) => z.k !== d.key); else f.slots.push({ k: d.key, t: f.slots.at(-1)?.t || f.t1 }); sort(); v.redraw(); } }, String(d.day), has.has(d.key) && ring('draw')) : h('i', { key: d.key })))),
        f.slots.length ? h('div.cal-picked', { key: 'ls' }, f.slots.map((z, i) => h('div', { key: z.k + '#' + f.slots.slice(0, i).filter((q) => q.k === z.k).length }, h('b', md(z.k), h('small', wday(z.k))), input({ type: 'time', value: z.t, label: md(z.k) + '的時間', onchange: (t) => { if (t) { z.t = t; v.redraw(); } } }), iconBtn('plus', md(z.k) + '再加一個時間', () => { f.slots.splice(i + 1, 0, { k: z.k, t: two((+z.t.slice(0, 2) + 3) % 24) + z.t.slice(2) }); v.redraw(); }, { disabled: full }), iconBtn('x', '拿掉' + md(z.k) + ' ' + z.t, () => { f.slots.splice(i, 1); v.redraw(); })))) : h('p.cal-tip', { key: 'tip' }, '點可以的日子，最多 8 個。')
      ];
    };
    const save = async () => {
      const title = f.title.replace(/\s+/g, ' ').trim(), body = f.body.trim(), d = { place: f.place.replace(/\s+/g, ' ').trim() || null, color: f.color, remind: f.remind.length ? [...f.remind].sort((a, b) => a - b) : null, who: f.who?.length ? f.who : null, tz: ZONE }; let patch;
      if (!title) { err = '寫一下要做什麼。'; v.redraw.now(); v.body.scrollTo({ top: 0 }); v.inner.querySelector('textarea')?.focus(); return; }
      if (f.find) {
        const slots = [...new Set(f.slots.map((z) => at(z.k, z.t)))].filter((t) => t > s.now()).sort((a, b) => a - b); if (slots.length < 2) throw new Error('至少選兩個還沒過的時間，大家才有得選。');
        patch = { title, body, state: 'find', due: null, data: { ...d, slots: slots.map(iso), len: f.len, start: null, end: null, allDay: null, repeat: null, stop: null } };
      } else {
        const a = at(f.d1, f.t1), b = at(f.d2, f.t2); if (f.all ? f.d2 < f.d1 : b < a) throw new Error('結束比開始早，改一下時間。');
        if (f.repeat === 'day' && (f.all ? f.d2 > f.d1 : b - a >= 864e5)) throw new Error('每天重複的活動不能超過一天。');
        const p = pack({ title, allDay: f.all, day: f.d1, last: f.d2, start: a, end: b }); patch = { ...p, body, state: '', data: { ...d, ...p.data, repeat: f.repeat || null, stop: f.repeat && isKey(f.stop) ? f.stop : null, slots: null, len: null } };
        // 換了重複的方式：之前拿掉的那幾次就不算數了
        if (x && !o.one && x.data.repeat && x.data.repeat !== f.repeat) for (const k in x.data) if (/^x\d{4}-/.test(k)) patch.data[k] = null;
      }
      const done = () => { saved = true; if (!x) prefs.set(key, null); cal.go((f.find ? f.slots[0].k : f.d1)); };
      if (x && o.one) { await s.save(x.id, { data: { ['x' + o.one.on]: 1 } }); const y = await put(cal, { ...patch, data: { ...patch.data, of: x.id } }); done(); v.close(); app.toast('這一次改好了', { action: { label: '發到聊天', run: () => app.share(y).catch((e) => stage.fail(e)) } }); return; }
      if (x) {
        try { await s.save(x.id, patch); } catch (e) {
          if (e.code !== 'CONFLICT') throw e; const n = e.item, w = await stage.choose({ title: '對方剛剛也改了', text: n ? '現在是「' + n.title + '」' + (n.due ? '，' + time.at(n.due) : '') + '。' : '', items: [{ id: 'mine', title: '用我的' }, { id: 'theirs', title: '用對方的' }] });
          if (!w) return; if (w === 'mine') await s.save(x.id, patch, { force: true });
        }
        done(); v.close(); app.toast('改好了'); return;
      }
      const y = await put(cal, patch); done(); v.close(); app.toast(f.find ? '建好了，發出去請大家圈' : '加進 ' + time.date(time.fromKey(f.d1)), { action: { label: '發到聊天', run: () => app.share(y).catch((e) => stage.fail(e)) } });
    };
    v.foot(btn(x ? '儲存' : '加進日程', app.run(save), { kind: 'main' }));
    if (!x && !f.title && !('ontouchstart' in window)) requestAnimationFrame(() => v.inner.querySelector('textarea')?.focus());
  });
}
