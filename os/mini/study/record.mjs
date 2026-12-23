// 讀書紀錄：每讀十分鐘疊一張紙。一個人一列、一天一疊，紙疊多高就是讀了多久；數字和表格都在，不用靠顏色分辨是誰。
// 不算「連續幾天」：借書單上只蓋讀過的那幾天，沒讀的日子不會被記一筆。
import { h, svg, icon, btn, iconBtn, avatar, section, name, tone } from '../../social/kit.mjs';
import * as time from '../../social/time.mjs';
import { week, minutes, stamps, sum, hm, slotOf, fieldOf } from './clock.mjs';
import { Desk } from './room.mjs';

const UNITS = [10, 15, 20, 30, 60];
const today = (app) => time.dayKey(app.store.now());
/** 有讀書的人：自己排第一，其他照讀了多久；兩個人的聊天一定兩個人都在 */
function readers(app, days) {
  const logs = app.store.list('log'), all = app.room.people.map((p) => ({ p, m: minutes(logs, p.id, days) })).map((x) => ({ ...x, sum: x.m.reduce((a, b) => a + b, 0) }));
  return all.filter((x) => x.sum || x.p.me || app.room.direct).sort((a, b) => !!b.p.me - !!a.p.me || b.sum - a.sum);
}
const unitOf = (rows, tall) => { const top = Math.max(0, ...rows.flatMap((x) => x.m)); return UNITS.find((u) => top / u <= tall) || 60; };
/** 一疊紙。每張稍微歪一點點，位置照日期算，重畫不會跳 */
function stack(mins, unit, seed, w = 26, step = 4) {
  const n = Math.min(40, Math.ceil(mins / unit)), hgt = Math.max(1, n * step); let k = 7; for (const c of seed) k = (k * 31 + c.charCodeAt(0)) >>> 0;
  return svg('svg.study-stack', { viewBox: `0 0 ${w} ${hgt}`, style: { width: w + 'px', height: hgt + 'px' }, 'data-so': '', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, i) => { k = (k * 1103515245 + 12345) >>> 0; const part = i === n - 1 ? Math.max(.34, (mins - i * unit) / unit) : 1, off = ((k >>> 8) % 5) * .5 - 1; return svg('rect', { x: 2 + off, y: hgt - (i + 1) * step + 1, width: Math.max(4, (w - 4) * Math.min(1, part)), height: step - 1.4, rx: .8 }); }));
}

/** 主頁上的這個禮拜：整塊按下去看紀錄 */
export function weekChart(app, open) {
  const day = today(app), days = week(day), rows = readers(app, days), shown = rows.slice(0, 4), unit = unitOf(shown, 11), total = rows.reduce((a, x) => a + x.sum, 0);
  if (!total) return h('p.study-none', { key: 'none' }, '還沒有紀錄。讀完一輪，時間就會疊在這裡。');
  return h('button.study-week', { key: 'week', onclick: () => open(day), 'aria-label': '這個禮拜的讀書時間：' + rows.map((x) => (x.p.me ? '我' : app.room.nameOf(x.p.id)) + ' ' + hm(x.sum)).join('、') },
    shown.map((x) => h('span.r', { key: x.p.id, class: tone(x.p.id) }, avatar(x.p, 28), h('span.w', h('b.so-clip', { 'data-no-hans': '' }, x.p.me ? '我' : app.room.nameOf(x.p.id)), h('small', x.sum ? hm(x.sum) : '還沒讀')),
      h('span.days', x.m.map((m, i) => h('i', { key: days[i], class: days[i] === day && 'now' }, m > 0 && stack(m, unit, x.p.id + days[i], 22)))))),
    h('span.ax', { 'aria-hidden': 'true' }, h('small', '一張是 ' + unit + ' 分鐘'), h('span.days', ['一', '二', '三', '四', '五', '六', '日'].map((t, i) => h('i', { key: t, class: days[i] === day ? 'now' : days[i] > day && 'far' }, t)))),
    rows.length > shown.length && h('small.rest', '還有 ' + (rows.length - shown.length) + ' 個人'));
}

export function records(app, from) {
  let back = 0, sel = from || today(app), month = 0;
  app.page((v) => {
    v.el.classList.add('study-rec'); v.title('讀書紀錄', { sub: app.room.title });
    const s = app.store, who = (p) => (p.me ? '我' : app.room.nameOf(p.id));
    const change = async (day) => {
      const row = s.list('log', { where: (x) => x.author === app.me && x.slot === slotOf(day) })[0], old = sum(row?.data[fieldOf(day)]);
      const t = await app.stage.ask({ title: '改這一天的時間', label: time.date(time.fromKey(day)) + '讀了幾分鐘', value: old ? String(old) : '', placeholder: '例如 50', max: 4, mode: 'numeric', hint: '忘了按開始、在別的地方讀的，都可以補在這裡。', check: (x) => (/^\d{1,4}$/.test(x || '0') && +x <= 1440 ? '' : '填 0 到 1440 之間的數字。') });
      if (t == null) return; try { await new Desk(app).amend(day, +t || 0); app.toast('改好了'); } catch (e) { app.stage.fail(e); }
    };
    v.draw(() => {
      const day = today(app), days = week(day, back), rows = readers(app, days), unit = unitOf(rows, 14), logs = s.list('log'); if (!days.includes(sel)) sel = days.includes(day) ? day : days[0];
      const range = time.date(time.fromKey(days[0])) + '到' + time.date(time.fromKey(days[6])).replace(/^.*年 /, ''), i = days.indexOf(sel), mine = rows.find((x) => x.p.me);
      const done = rows.map((x) => ({ x, did: logs.find((l) => l.author === x.p.id && l.slot === slotOf(sel))?.data['g' + sel.slice(8)] || [] }));
      const first = new Date(time.fromKey(day)), M = new Date(first.getFullYear(), first.getMonth() - month, 1), slot = time.dayKey(M).slice(0, 7), dated = stamps(logs).filter((x) => x.day.startsWith(slot)).reverse(), my = dated.filter((x) => x.who.includes(app.me)).length;
      const prev = week(day, back + 1), mk = (x) => sum(Object.entries(logs.find((l) => l.author === x.p.id && l.slot === day.slice(0, 7))?.data || {}).filter(([k]) => k[0] === 'd').map(([, a]) => [0, sum(a)]));
      return [
        h('div.study-nav', { key: 'nav' }, iconBtn('chevron-left', '前一個禮拜', () => { back++; sel = ''; v.redraw(); }), h('b', back === 0 ? '這個禮拜' : back === 1 ? '上個禮拜' : range), back > 0 && h('small', range), iconBtn('chevron-right', '後一個禮拜', () => { back--; sel = ''; v.redraw(); }, { disabled: back === 0 })),
        h('div.study-plot', { key: 'plot' },
          rows.map((x) => h('div.r', { key: x.p.id, class: tone(x.p.id) }, h('header', avatar(x.p, 26), h('b.so-clip', { 'data-no-hans': '' }, who(x.p)), h('span', x.sum ? hm(x.sum) : '沒有紀錄')),
            h('div.days', x.m.map((m, k) => h('button', { key: days[k], class: days[k] === sel && 'on', disabled: days[k] > day, onclick: () => { sel = days[k]; v.redraw(); }, 'aria-pressed': days[k] === sel, 'aria-label': time.weekday(time.fromKey(days[k])) + '，' + who(x.p) + (m ? '讀了 ' + hm(m) : '沒有紀錄') }, m > 0 && days[k] === sel && h('small', String(m)), m > 0 && stack(m, unit, x.p.id + days[k], 30)))))),
          h('div.ax', { 'aria-hidden': 'true' }, days.map((k) => h('span', { key: k, class: [k === sel && 'on', k > day && 'far'] }, h('b', time.weekShort(time.fromKey(k))), h('i', String(+k.slice(8)))))),
          h('p.key', '一張紙是 ' + unit + ' 分鐘')),
        section(time.date(time.fromKey(sel)) + ' ' + time.weekday(time.fromKey(sel)), { key: 'day' }, h('div.study-day', done.map(({ x, did }) => h('div', { key: x.p.id }, avatar(x.p, 32), h('span.x', h('b', { 'data-no-hans': '' }, who(x.p)), did.length > 0 && h('small', { 'data-no-hans': '' }, '做完了：' + did.join('、'))), h('span.n', x.m[i] ? hm(x.m[i]) : '沒有紀錄'), x.p.me && h('button.so-tb', { onclick: () => change(sel) }, x.m[i] ? '改' : '補')))),
          !mine && null),
        section('加起來', { key: 'sum' }, h('table.study-sum', h('thead', h('tr', h('th', ''), h('th', back ? '那個禮拜' : '這個禮拜'), h('th', '前一個禮拜'), h('th', '這個月'))),
          h('tbody', rows.map((x) => h('tr', { key: x.p.id }, h('th', h('span.so-clip', { 'data-no-hans': '' }, who(x.p))), [x.sum, minutes(logs, x.p.id, prev).reduce((a, b) => a + b, 0), mk(x)].map((n, k) => h('td', { key: k }, n ? hm(n) : '')))))) ),
        h('section.so-sec', { key: 'slip' }, h('div.study-slip', h('header', h('b', '讀書的日子'), iconBtn('chevron-left', '前一個月', () => { month++; v.redraw(); }), h('span', (M.getFullYear() === first.getFullYear() ? '' : M.getFullYear() + ' 年 ') + (M.getMonth() + 1) + ' 月'), iconBtn('chevron-right', '後一個月', () => { month--; v.redraw(); }, { disabled: month === 0 })),
          h('ol', Array.from({ length: Math.max(12, Math.ceil(dated.length / 4) * 4) }, (_, k) => { const x = dated[k]; return h('li', { key: x?.day || 'e' + k }, x && h('span', { class: ['ink' + (+x.day.slice(8) * 7) % 3, x.who.length > 1 && 'two'], style: { '--a': ((+x.day.slice(8) * 37) % 9 - 4) * .8 + 'deg', '--x': (+x.day.slice(8) * 13) % 7 - 3 + 'px' }, 'aria-label': time.date(time.fromKey(x.day)) + '，' + x.who.map((p) => (p === app.me ? '我' : app.room.nameOf(p))).join('、') }, M.getMonth() + 1 + '.' + x.day.slice(8))); })),
          h('p', dated.length ? (my ? '我讀了 ' + my + ' 天' : '我還沒讀') + (app.room.direct && dated.length !== my || dated.length > my ? '，大家加起來有 ' + dated.length + ' 天' : '') : '這個月還沒有蓋章')))
      ];
    });
  });
}
