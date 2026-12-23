// 一起學習：打開就是自習室——同一個倒數、誰在座位上、今天各自幾分鐘；下面是單字卡、題庫、學習計畫、共同書架。
// 計時與分鐘在 study-room.mjs，單字 study-cards.mjs、題目 study-quiz.mjs、計畫 study-plan.mjs，計算在 study-model.mjs。
import { h, svg, css, icon, btn, iconBtn, avatar, field, input, chips, segmented, stepper, toggle, time } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { desk, rung } from './study-room.mjs';
import { beat, bornToday, minutes, queue, streak, sum, week } from './study-model.mjs';
import { myMark } from './store.mjs';
await css(import.meta.url, './study.css');

const TICKS = 60, two = (n) => String(n).padStart(2, '0'), left = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return two(Math.floor(s / 60)) + ':' + two(s % 60); };
const PHASE = { focus: '專注', rest: '休息', long: '長休息' }, DO = ['背單字', '寫作業', '看書', '做題', '寫作', '工作'];
export const nameFor = (app) => (id) => (id === app.me ? '我' : app.room.nameOf(id));
export const mins = (n) => { n = Math.round(n); return n < 60 ? n + ' 分' : Math.floor(n / 60) + ' 小時' + (n % 60 ? ' ' + (n % 60) + ' 分' : ''); };

export default {
  async open(app, item) {
    const s = app.store, id = item?.id || item; home(app);
    if (id) { let x = s.get(id); if (x?.kind === 'word') x = s.get(x.parent); if (!x) { app.toast('這個已經不在了'); return; }
      if (x.kind === 'deck') (await import('./study-cards.mjs')).openDeck(app, x.id); if (x.kind === 'quiz') (await import('./study-quiz.mjs')).openQuiz(app, x.id); if (x.kind === 'plan') (await import('./study-plan.mjs')).openPlan(app, x.id); }
  },
  brief(app) { const s = app.store, r = s.list('room')[0], n = (r?.marks || []).filter((m) => m.k === 'here' && m.v?.until > s.now()).length; return n ? n + ' 人在自習室' : ''; }
};

function home(app) {
  const s = app.store, D = desk(app), name = nameFor(app);
  return app.page((v) => {
    const fail = oops(app, () => v.redraw()), act = (fn) => app.run(() => { rung(); return Promise.resolve(fn()).catch(fail); }); let shape = '';
    v.title('一起學習', { sub: app.room.title }); v.right(app.more(() => [!locked(app) && { icon: 'timer', label: '計時設定', run: setup }, { icon: 'calendar-check', label: '學習紀錄', run: () => record(app) }].filter(Boolean)));
    // 數字每半秒自己換，不重畫整頁；階段、座位變了才重畫
    v.on(D.on((t) => { const now = t || D.turn(), el = v.body.querySelector('.st-clock'); if (el) { el.querySelector('.num').textContent = left(now.left); fill(el, now); } const k = now.phase + now.round + now.on + now.paused + app.room.people.filter((p) => D.here(p.id)).length + Math.floor(D.today(app.me)); if (k !== shape) { shape = k; v.redraw(); } }));
    v.draw(() => {
      const lock = locked(app), t = D.turn(), mine = D.here(app.me), b = beat(D.d);
      const words = s.list('word'), know = (w) => myMark(w, 'know'), q = queue(words, know, s.now(), Math.max(0, 10 - bornToday(words, know, s.now()))), quizzes = s.list('quiz'), plans = s.list('plan', { where: (x) => x.state !== 'done' });
      v.foot(null);
      const clock = h('div.st-clock', { key: 'clock', class: [t.phase !== 'focus' && 'rest', !t.on && 'off', t.paused && 'paused'] }, ring(), h('div.mid', h('small', t.paused ? '暫停中' : t.on ? PHASE[t.phase] : '專注 ' + b.f + ' 分鐘'), h('b.num', { role: 'timer' }, left(t.left)), h('span.rounds', { 'aria-label': '第 ' + t.round + ' 輪，共 ' + t.rounds + ' 輪' }, Array.from({ length: Math.min(12, t.rounds) }, (_, i) => h('i', { key: i, class: t.on && (i + 1 < t.round || (i + 1 === t.round && t.phase !== 'focus')) ? 'on' : t.on && i + 1 === t.round ? 'now' : '' })))));
      fill(clock, t);
      return [lockBar(app), h('section.st-room', { key: 'room' }, clock, !lock && h('div.st-do', { key: 'do' }, !t.on ? btn('開始專注', act(() => D.press('start')), { kind: 'main', icon: 'play', key: 's' })
        : [iconBtn('square', '結束', act(async () => { if (await app.stage.confirm({ title: '結束這次計時？', text: '大家的倒數都會停。', ok: '結束' })) await D.press('stop'); }), { key: 'x' }), t.paused ? btn('繼續', act(() => D.press('resume')), { kind: 'main', icon: 'play', key: 'r' }) : mine ? btn('暫停', act(() => D.press('pause')), { kind: 'main', icon: 'pause', key: 'p' }) : btn('坐下', act(() => D.sit()), { kind: 'main', icon: 'plus', key: 'j' }), iconBtn('skip-forward', '跳過這段', act(() => D.press('skip')), { key: 'n' })])),
        seats(lock, t),
        h('div.st-more', { key: 'more' }, tile('layers', '單字卡', q.due.length ? q.due.length + ' 張要複習' : words.length ? words.length + ' 張' : '', async () => (await import('./study-cards.mjs')).decks(app)), tile('list-checks', '題庫', quizzes.length ? quizzes.length + ' 份' : '', async () => (await import('./study-quiz.mjs')).quizzes(app)),
          tile('target', '學習計畫', plans.length ? plans.length + ' 個進行中' : '', async () => (await import('./study-plan.mjs')).plans(app)), tile('library', '共同書架', '', () => app.open('books')))];
    });
    const tile = (ic, t, sub, run) => h('button', { key: t, onclick: app.run(run) }, icon(ic, 22), h('b', t), sub && h('small', sub));
    // 座位：頭像、在做什麼、這週七天、今天幾分鐘
    const seats = (lock) => {
      const days = week(s.now()), logs = s.list('log'), all = app.room.people.map((p) => { const map = minutes(logs, p.id, days[0], days[6]); const today = D.today(p.id), k = time.dayKey(s.now()); if (today) map.set(k, today); return { p, here: D.here(p.id), today, map, all: sum(map) }; }).filter((x) => app.room.direct || x.p.me || x.here || x.all).sort((a, b) => !!b.p.me - !!a.p.me || !!b.here - !!a.here || b.all - a.all), top = Math.max(30, ...all.flatMap((x) => [...x.map.values()]));
      return h('section.st-seats', { key: 'seats' }, h('header', h('h3', '這週'), h('button', { onclick: () => record(app) }, '紀錄', icon('chevron-right', 15))), all.slice(0, 20).map((x) => h('div.st-seat', { key: x.p.id, class: x.here && 'in' }, h('span.av', avatar(x.p, 38), x.here && h('i', { 'aria-hidden': 'true' })), x.p.me && x.here && !lock ? h('button.w', { onclick: mySeat }, h('b', '我'), h('small.so-clip', { 'data-no-hans': '' }, x.here.do || '在做什麼')) : h('span.w', h('b.so-clip', { 'data-no-hans': '' }, name(x.p.id)), h('small.so-clip', { 'data-no-hans': '' }, x.here ? x.here.do || '在座位上' : '不在')),
        h('span.wk', { role: 'img', 'aria-label': '這週 ' + mins(x.all) }, days.map((d) => h('i', { key: d, class: d === time.dayKey(s.now()) && 'td' }, h('i', { style: { height: Math.min(100, ((x.map.get(d) || 0) / top) * 100) + '%' } })))), h('span.n', h('b', String(Math.round(x.today))), h('small', '分')))));
    };
    const mySeat = () => { let what = D.here(app.me)?.do || ''; const l = app.stage.sheet({ title: '在做什麼', body: () => [chips(DO.map((x) => [x, x]), what, (k) => { what = k || ''; l.redraw(); }), field(null, input({ value: what, max: 20, label: '在做什麼', placeholder: '自己寫', oninput: (t) => { what = t; } }), { key: 'w' })], foot: [btn('離開座位', act(async () => { l.close(); await D.leave(); }), { icon: 'door-open' }), btn('好了', act(async () => { l.close(); await D.sit(what.trim()); }), { kind: 'main' })] }); };
    function setup() {
      const b = beat(D.d), num = (label, k, min, max) => h('div.st-line', { key: k }, h('span', label), stepper(b[k], (n) => { b[k] = n; l.redraw(); }, { min, max, step: k === 'k' ? 1 : k === 'f' ? 5 : 1, label })), on = D.turn().on;
      const l = app.stage.sheet({ title: '計時設定', body: () => [segmented([['25/5/15/4', '25・5'], ['50/10/20/2', '50・10'], ['90/20/30/2', '90・20']], [b.f, b.r, b.l, b.k].join('/'), (k) => { [b.f, b.r, b.l, b.k] = k.split('/').map(Number); l.redraw(); }, { name: 'st-beat', label: '常用' }), h('div.st-lines', { key: 'n' }, num('專注', 'f', 5, 180), num('休息', 'r', 1, 60), num('長休息', 'l', 5, 90), num('幾輪', 'k', 1, 12)), h('div.st-line', { key: 'snd' }, h('span', '結束時響一聲'), toggle(D.loud, (x) => { D.loud = x; if (x) rung(); }, '結束時響一聲')), on && h('p.so-note', { key: 'no' }, '計時中改了，會從頭開始。')],
        foot: btn('存好', act(async () => { const old = beat(D.d), diff = ['f', 'r', 'l', 'k'].some((k) => old[k] !== b[k]); if (diff) { if (on) await D.settle(); await D.set(on ? { ...b, t0: s.now(), on: s.now(), hold: null, was: null } : b); if (on) await D.sit(); } l.close(); }), { kind: 'main', block: true }) });
    }
  });
}
const ring = () => svg('svg', { viewBox: '0 0 240 240', 'aria-hidden': 'true', 'data-so': '' }, Array.from({ length: TICKS }, (_, i) => { const a = (i / TICKS) * Math.PI * 2 - Math.PI / 2, r1 = i % 5 ? 104 : 100; return svg('line', { x1: (120 + Math.cos(a) * r1).toFixed(2), y1: (120 + Math.sin(a) * r1).toFixed(2), x2: (120 + Math.cos(a) * 113).toFixed(2), y2: (120 + Math.sin(a) * 113).toFixed(2) }); }));
function fill(el, t) { const n = t.on ? Math.floor((t.past / t.total) * TICKS + .0001) : 0, all = el.querySelectorAll('line'); if (+el.dataset.n === n && el.dataset.k === t.phase) return; el.dataset.n = n; el.dataset.k = t.phase; all.forEach((x, i) => x.classList.toggle('on', i < n)); }

/** 學習紀錄：一個月一張，看哪幾天有學 */
function record(app) {
  const s = app.store, D = desk(app), name = nameFor(app); let who = app.me, at = new Date(s.now()); at = new Date(at.getFullYear(), at.getMonth(), 1);
  app.page((v) => {
    const fail = oops(app, () => v.redraw()); v.title('學習紀錄');
    v.draw(() => {
      const y = at.getFullYear(), m = at.getMonth(), n = new Date(y, m + 1, 0).getDate(), lead = (at.getDay() + 6) % 7, today = time.dayKey(s.now()), logs = s.list('log'), key = (d) => time.dayKey(new Date(y, m, d)), map = minutes(logs, who, key(1), key(n)); if (today >= key(1) && today <= key(n) && D.today(who)) map.set(today, D.today(who));
      const ever = new Set([...minutes(logs, who, '0000-00-00', '9999-99-99')].filter((x) => x[1] >= 1).map((x) => x[0])); if (D.today(who) >= 1) ever.add(today); const run = streak(ever, s.now()), days = [...map.values()].filter((x) => x >= 1).length, people = app.room.people.filter((p) => app.room.direct || p.me || logs.some((x) => x.author === p.id));
      v.foot(locked(app) || who !== app.me ? null : btn('補記', () => { const f = { d: today, n: 30 }; const l = app.stage.sheet({ title: '補記', body: () => [field('哪天', input({ type: 'date', value: f.d, max: undefined, onchange: (t) => { f.d = t || today; } }), { key: 'd' }), h('div.st-line', { key: 'n' }, h('span', '分鐘'), stepper(f.n, (q) => { f.n = q; l.redraw(); }, { min: 5, max: 600, step: 5, label: '分鐘' }))], foot: btn('記上去', app.run(async () => { if (f.d > today) { app.toast('這天還沒到'); return; } l.close(); await D.add(f.d, f.n).catch(fail); }), { kind: 'main', block: true }) }); }, { kind: 'main', block: true, icon: 'plus' }));
      const go = (k) => { at = new Date(y, m + k, 1); v.redraw(); }, last = key(n) >= today;
      return [people.length > 1 && h('div.st-who', { key: 'who' }, people.length < 4 ? segmented(people.sort((a, b) => !!b.me - !!a.me).map((p) => [p.id, name(p.id)]), who, (k) => { who = k; v.redraw(); }, { name: 'st-who', label: '看誰的' }) : chips(people.map((p) => [p.id, name(p.id)]), who, (k) => { if (k) who = k; v.redraw(); })),
        h('div.st-sum', { key: 'sum' }, [[mins(sum(map)), '這個月'], [days + ' 天', '有學'], [run + ' 天', '連續']].map(([b, t]) => h('div', { key: t }, h('b', b), h('small', t)))),
        h('section.st-month', { key: 'm' + y + m }, h('header', iconBtn('chevron-left', '上個月', () => go(-1)), h('b', y + ' 年 ' + (m + 1) + ' 月'), iconBtn('chevron-right', '下個月', () => go(1), { disabled: last })), h('div.g', [...'一二三四五六日'].map((w) => h('small', { key: w }, w)), Array.from({ length: lead }, (_, i) => h('span', { key: 'e' + i })), Array.from({ length: n }, (_, i) => { const k = key(i + 1), q = map.get(k) || 0; return h('span', { key: k, class: ['d', q >= 1 && 'l' + (q < 30 ? 1 : q < 60 ? 2 : q < 120 ? 3 : 4), k === today && 'td'], 'aria-label': i + 1 + ' 日 ' + mins(q) }, h('b', String(i + 1)), q >= 1 ? h('small', String(Math.round(q))) : null); })))];
    });
  });
}
