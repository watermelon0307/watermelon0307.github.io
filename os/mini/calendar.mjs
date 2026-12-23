// 共同日程：月、週、清單三種看法，底下一格直接打「週六七點吃飯」就能約。
// 還沒有人確認的約定（state 'ask'）不會出現在月曆上，只在最上面的「等確認」。
// 算法 calendar-core · 零件與回覆 calendar-parts · 表單 calendar-edit · 一件事 calendar-event · 聊天卡片 calendar-card
import { h, icon, iconBtn, segmented, section, empty, btn, time } from '../social/kit.mjs';
import { cache, prefs } from '../social/net.mjs';
import { when } from '../shared/when.mjs';
import { locked, lockBar } from './parts.mjs';
import { times, nextOf, byTime, waitsMe, dateLine, clock } from './calendar-core.mjs';
import { line, hue } from './calendar-parts.mjs';
import { confirmSheet, fresh } from './calendar-edit.mjs';
import { openEvent } from './calendar-event.mjs';
import { card } from './calendar-card.mjs';

const DAY = 864e5, VIEWS = [['month', '月'], ['week', '週'], ['list', '清單']];
const live = (x) => x.state !== 'ask';

/** 等確認的約定：等我的排前面 */
function waiting(app) { const all = app.store.list('event', { state: 'ask', where: (x) => x.data.repeat || x.due > Date.now() - DAY || (x.data.allDay && x.due > Date.now() - 2 * DAY) }).sort((a, b) => a.due - b.due), me = all.filter((x) => waitsMe(app.room, x, app.me)); return { all: [...me, ...all.filter((x) => !me.includes(x))], me }; }
function openWaiting(app) {
  app.page((v) => {
    v.title('等確認', { sub: app.room.title });
    v.draw(() => { const w = waiting(app); return w.all.length ? h('div.mcal-waits', w.all.map((x) => h('div.mcal-card.wide', { key: x.id }, card(app, x, () => openEvent(app, x.id))))) : empty({ icon: 'calendar-check', title: '都確認好了', action: { label: '回到日程', onclick: () => v.close(), kind: 'ghost' } }); });
  });
}

export default {
  brief(app) { const o = app.store.list('event', { where: live }).map((x) => x.state === '' && nextOf(x)).filter(Boolean).sort(byTime)[0]; return o ? '下一個：' + time.day(o.at) + ' ' + o.x.title : ''; },
  open(app, item) {
    const s = app.store, keep = cache('cal.view'); let mode = keep.get() || 'month', now = new Date(), y = now.getFullYear(), m = now.getMonth(), sel = time.dayKey(), monday = 0, past = false, shown = 40;
    const toWeek = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (d.getDay() + 6) % 7); monday = +d; }; toWeek(now);
    app.page((v) => {
      v.title('共同日程', { sub: app.room.title });
      v.right(app.more(() => [
        { icon: 'message-circle', label: '聊天約定提示', sub: prefs.peek('cal.hint') === false ? '已關閉' : '已開啟', run: () => { const on = prefs.peek('cal.hint') === false; prefs.set('cal.hint', on ? null : false, 0); app.toast(on ? '聊天裡會提示約定' : '不再提示'); } },
        { icon: 'smartphone', label: '放到主畫面', run: () => app.open('widget') }
      ], { share: null, home: true }));
      const go = (o) => openEvent(app, o.x.id, o.key);
      const add = async (from) => { if (locked(app)) return; const x = await confirmSheet(app, fresh(app, from)); if (x && v.alive && x.due) { const d = new Date(x.data.allDay ? time.fromKey(x.data.start) : x.due); y = d.getFullYear(); m = d.getMonth(); sel = time.dayKey(d); toWeek(d); v.redraw(); } };
      const quick = h('input', { placeholder: '週六七點吃飯', 'aria-label': '加一個約定', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); say(); } } });
      const say = () => { const t = quick.value.replace(/\s+/g, ' ').trim(); quick.value = ''; quick.blur(); const r = t && when(t); add(r ? { ...r, title: r.title || (r.place ? '' : r.rest) } : { day: sel, title: t.slice(0, 60) }); };
      if (!locked(app)) v.foot(h('div.mi-quick', quick, iconBtn('plus', '新的約定', say)));

      const range = (a, b) => s.list('event', { where: live }).flatMap((x) => times(x, a, b)).sort(byTime);
      const byDay = (os, days) => { const map = new Map(days.map((k) => [k, []])); for (const o of os) for (const k of days) if (k >= o.first && k <= o.last) map.get(k).push(o); return map; };
      const top = (title, small, back, next, today) => h('div.mcal-top', { key: 'top' }, h('h2', title, small && h('small', small)), today && h('button.mcal-now', { onclick: today }, '今天'), iconBtn('chevron-left', '往前', back), iconBtn('chevron-right', '往後', next));

      const hop = (n) => { const d = new Date(y, m + n, 1), t = new Date(); y = d.getFullYear(); m = d.getMonth(); sel = time.dayKey(y === t.getFullYear() && m === t.getMonth() ? t : d); v.redraw(); };
      function month() {
        const cells = time.monthGrid(y, m), days = cells.map((c) => c.key), map = byDay(range(cells[0].at, cells[cells.length - 1].at + 26 * 36e5), days), today = time.dayKey(), t = new Date(), here = y === t.getFullYear() && m === t.getMonth();
        const mine = (map.get(sel) || []); let x0 = 0, y0 = 0, id = null;
        const swipe = { onpointerdown: (e) => { id = e.pointerId; x0 = e.clientX; y0 = e.clientY; }, onpointerup: (e) => { if (e.pointerId !== id) return; id = null; const dx = e.clientX - x0; if (Math.abs(dx) > 56 && Math.abs(dx) > 2 * Math.abs(e.clientY - y0)) { hop(dx < 0 ? 1 : -1); e.currentTarget.__swiped = Date.now(); } }, onpointercancel: () => { id = null; } };
        return [
          top(m + 1 + ' 月', String(y), () => hop(-1), () => hop(1), !here && (() => { y = t.getFullYear(); m = t.getMonth(); sel = today; v.redraw(); })),
          h('div.mcal-grid', { key: 'grid', role: 'group', 'aria-label': y + ' 年 ' + (m + 1) + ' 月', ...swipe }, '日一二三四五六'.split('').map((c) => h('i', { 'aria-hidden': 'true' }, c)),
            cells.map((c) => { const os = map.get(c.key).filter((o) => o.x.state === ''), run = os.find((o) => o.first !== o.last), dots = [...new Map(os.filter((o) => o !== run).map((o) => [o.id, o])).values()].slice(0, 3);
              return h('button.mcal-day', { key: c.key, class: [!c.in && 'off', c.key === today && 'today'], 'aria-pressed': c.key === sel, 'aria-label': dateLine(c.at) + (os.length ? '，' + os.length + ' 件事' : ''), onclick: (e) => { if (Date.now() - (e.currentTarget.parentNode.__swiped || 0) < 400) return; sel = c.key; if (!c.in) { const d = new Date(c.at); y = d.getFullYear(); m = d.getMonth(); } v.redraw(); } }, h('b', String(c.day)),
                h('span.mcal-dots', run && h('i.run', { class: [hue(app, run.x.author), run.first === c.key && 'a', run.last === c.key && 'z'] }), dots.map((o) => h('i', { class: hue(app, o.x.author) })))); })),
          section(dateLine(time.fromKey(sel)), { key: 'day' }, h('div.so-list', mine.length ? mine.map((o) => line(app, o, () => go(o))) : h('button.mcal-none', { disabled: locked(app), onclick: () => add({ day: sel }) }, locked(app) ? '這天沒有安排' : [icon('plus'), '加在這一天'])))
        ];
      }
      function week() {
        const days = Array.from({ length: 7 }, (_, i) => { const d = new Date(monday); d.setDate(d.getDate() + i); return d; }), keys = days.map((d) => time.dayKey(d)), map = byDay(range(+days[0], +days[6] + 26 * 36e5), keys), today = time.dayKey(), a = days[0], b = days[6], move = (n) => { const d = new Date(monday); d.setDate(d.getDate() + n * 7); monday = +d; v.redraw(); };
        return [
          top(a.getMonth() + 1 + ' 月', a.getDate() + ' – ' + (a.getMonth() === b.getMonth() ? '' : b.getMonth() + 1 + ' 月 ') + b.getDate() + ' 日', () => move(-1), () => move(1), !keys.includes(today) && (() => { toWeek(Date.now()); v.redraw(); })),
          h('div.mcal-week', { key: 'week' }, days.map((d, i) => { const os = map.get(keys[i]); return h('div.mcal-wk', { key: keys[i], class: [keys[i] === today && 'today', keys[i] < today && 'past'] },
            h('button.d', { 'aria-label': dateLine(d) + '，加一個約定', disabled: locked(app), onclick: () => add({ day: keys[i] }) }, h('b', String(d.getDate())), h('small', '週' + time.weekShort(d))),
            h('div.l', os.length ? os.slice(0, 6).map((o) => h('button.mcal-bit', { key: o.id, class: hue(app, o.x.author), onclick: () => go(o) }, h('i'), h('span.so-clip', { style: o.x.state === 'canceled' ? { textDecoration: 'line-through', color: 'var(--ink2)' } : null }, o.x.title), h('small', o.allDay || o.first !== keys[i] ? '整天' : clock(o.at)))) : h('button.add', { 'aria-label': dateLine(d) + '，加一個約定', disabled: locked(app), onclick: () => add({ day: keys[i] }) }), os.length > 6 && h('button.mcal-bit', { onclick: () => { mode = 'month'; y = d.getFullYear(); m = d.getMonth(); sel = keys[i]; v.redraw(); } }, h('small', '還有 ' + (os.length - 6) + ' 件')))); }))
        ];
      }
      function all() {
        const t = Date.now(), base = time.fromKey(time.dayKey()), xs = s.list('event', { where: live });
        const os = past ? xs.flatMap((x) => (x.data.repeat ? times(x, t - 120 * DAY, base) : times(x, 0, base))).filter((o) => o.last < time.dayKey()).sort((a, b) => byTime(b, a)) : xs.flatMap((x) => (x.data.repeat ? times(x, base, base + 400 * DAY, 3) : times(x, base, 9e15))).sort(byTime);
        const months = []; for (const o of os.slice(0, shown)) { const d = new Date(o.at), k = d.getFullYear() + '-' + d.getMonth(), g = months.at(-1); if (g?.k === k) g.os.push(o); else months.push({ k, d, os: [o] }); }
        return [
          h('div', { key: 'tabs2', style: { padding: '0 var(--pad) 4px', display: 'flex', gap: '8px' } }, [[false, '接下來'], [true, '以前']].map(([k, label]) => h('button.so-chip', { class: past === k && 'on', 'aria-pressed': past === k, onclick: () => { past = k; shown = 40; v.redraw(); } }, label))),
          months.length ? months.map((g) => section((g.d.getFullYear() === now.getFullYear() ? '' : g.d.getFullYear() + ' 年 ') + (g.d.getMonth() + 1) + ' 月', { key: g.k }, h('div.so-list', g.os.map((o) => line(app, o, () => go(o), { leaf: true, now: t }))))) : empty({ icon: 'calendar', title: past ? '還沒有過去的約定' : '接下來沒有約定', action: past || locked(app) ? null : { label: '約一個時間', onclick: () => add({ day: time.dayKey() }) } }),
          os.length > shown ? h('div', { key: 'more', style: { padding: '16px 0', textAlign: 'center' } }, btn('再看 40 件', () => { shown += 40; v.redraw(); }, { small: true })) : null
        ];
      }
      v.draw(() => {
        const w = waiting(app);
        return [
          lockBar(app),
          h('div.mcal-tabs', { key: 'tabs' }, segmented(VIEWS, mode, (k) => { mode = keep.set(k); if (k === 'week') toWeek(time.fromKey(sel)); v.redraw(); }, { label: '怎麼看', name: 'mcal' })),
          w.all.length && !locked(app) ? h('button.mcal-ask', { key: 'ask', onclick: () => (w.all.length === 1 ? openEvent(app, w.all[0].id) : openWaiting(app)) }, icon('hourglass'), h('span', w.me.length ? w.me.length + ' 個約定等你回覆' : w.all.length + ' 個約定等確認'), icon('chevron-right')) : null,
          mode === 'month' ? month() : mode === 'week' ? week() : all()
        ];
      });
      // 跨過午夜、或手機醒來：今天要對
      let day = time.dayKey(); const tick = setInterval(() => { if (time.dayKey() !== day) { if (sel === day) sel = time.dayKey(); day = time.dayKey(); v.redraw(); } }, 60000); v.on(() => clearInterval(tick));
    });
    const x = item && s.get(item); if (x) openEvent(app, x.id); else if (item) app.toast('這個約定已經刪除');
  }
};
