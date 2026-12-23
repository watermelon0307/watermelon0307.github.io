// 學習計畫：目標、到哪天、每週幾分鐘、要做的事（一次的、每週都要的）。每個人自己勾，進度並排；可以放進共同日程。
//   plan  title · state ''|'done' · data { end:'2027-03-01', week 每週幾分鐘, steps:[{ id, t, w 每週都要, go 單字卡或題庫的編號 }] } · 標記 tick { d:[勾過的], k 這週的星期一, w:[這週勾過的] }
import { booked } from './pick-cover.mjs';
import { h, icon, btn, avatar, field, input, select, stepper, section, empty, toggle, time } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { MiniStore, marks, myMark } from './store.mjs';
import { desk } from './study-room.mjs';
import { minutes, sum, week } from './study-model.mjs';
import { mins, nameFor } from './study.mjs';

const uid4 = () => Math.random().toString(36).slice(2, 6), TZ = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Taipei';
const tickOf = (x, p) => x.marks.find((m) => m.k === 'tick' && m.p === p)?.v || {};
/** 這個人勾了哪些；每週的只算這一週 */
const done = (x, p, mon) => { const v = tickOf(x, p); return new Set([...(v.d || []), ...(v.k === mon ? v.w || [] : [])]); };
const part = (x, p, mon) => { const st = x.data.steps || [], d = done(x, p, mon); return st.length ? st.filter((y) => d.has(y.id)).length / st.length : 0; };
const until = (x, now) => { if (!x.data.end) return ''; const n = time.dayGap(time.fromKey(x.data.end), now); return n > 0 ? '還有 ' + n + ' 天' : n === 0 ? '就是今天' : '過了 ' + -n + ' 天'; };

export function plans(app) {
  const s = app.store, name = nameFor(app);
  app.page((v) => {
    v.title('學習計畫'); const add = () => editPlan(app).then((id) => id && openPlan(app, id));
    v.draw(() => {
      const all = s.list('plan'), lock = locked(app), mon = week(s.now())[0], now = all.filter((x) => x.state !== 'done').sort((a, b) => (a.data.end || '9') < (b.data.end || '9') ? -1 : 1), past = all.filter((x) => x.state === 'done'); v.foot(lock || !all.length ? null : btn('新計畫', add, { kind: 'main', block: true, icon: 'plus' }));
      if (!all.length) return [lockBar(app), h('div.st-blank', { key: 'blank' }, h('div.goal', { 'aria-hidden': 'true' }, icon('target', 44)), h('h2', '一起定個目標'), !lock && btn('新計畫', add, { kind: 'main', icon: 'plus' }))];
      const card = (x) => h('button', { key: x.id, class: x.state === 'done' && 'past', onclick: () => openPlan(app, x.id) }, h('header', h('b.so-clip2', { 'data-no-hans': '' }, x.title), x.state !== 'done' && x.data.end && h('small', until(x, s.now()))), x.state !== 'done' && lanes(app, x, mon, name, 2));
      return [lockBar(app), h('div.st-plans', { key: 'l' }, now.map(card)), past.length > 0 && section('達成了', { key: 'past' }, h('div.st-plans.in', past.map(card)))];
    });
  });
}
const crew = (app, x) => app.room.people.filter((p) => app.room.direct || p.me || tickOf(x, p.id).d?.length || tickOf(x, p.id).w?.length).sort((a, b) => !!b.me - !!a.me);
const lanes = (app, x, mon, name, max) => h('span.st-lanes', crew(app, x).slice(0, max).map((p) => { const n = part(x, p.id, mon); return h('span', { key: p.id, class: p.me && 'me' }, h('small.so-clip', { 'data-no-hans': '' }, name(p.id)), h('i', h('i', { style: { width: n * 100 + '%' } })), h('em', Math.round(n * 100) + '%')); }));

export function openPlan(app, id) {
  const s = app.store, D = desk(app), name = nameFor(app);
  app.page((v) => {
    const fail = oops(app, () => v.redraw()), X = () => s.get(id); v.title('');
    v.right(app.more(() => { const x = X(), lock = locked(app); return !x || lock ? [] : [{ icon: 'pencil', label: '編輯', run: () => editPlan(app, x) }, x.data.end && { icon: 'calendar', label: '放進日程', run: () => toCalendar(x) }, { icon: x.state === 'done' ? 'undo' : 'flag', label: x.state === 'done' ? '繼續進行' : '達成了', run: () => s.save(id, { state: x.state === 'done' ? '' : 'done' }, { force: true }).catch(fail) }, (app.lead || x.author === app.me) && { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); } }].filter(Boolean); }, { share: X }));
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ icon: 'target', title: '這個計畫已經刪除了' }); }
      const lock = locked(app), days = week(s.now()), mon = days[0], mine = done(x, app.me, mon), st = x.data.steps || [], logs = s.list('log'), people = crew(app, x);
      const tick = (y) => { const v0 = myMark(x, 'tick') || {}, on = mine.has(y.id), flip = (l = []) => (on ? l.filter((q) => q !== y.id) : [...l, y.id]), live = new Set(st.map((q) => q.id)), keep = (l = []) => l.filter((q) => live.has(q)); const next = { d: keep(y.w ? v0.d : flip(v0.d)), k: mon, w: keep(y.w ? flip(v0.k === mon ? v0.w : []) : v0.k === mon ? v0.w : []) }; s.mark(id, 'tick', next).catch(fail); };
      const line = (y) => { const also = people.filter((p) => !p.me && done(x, p.id, mon).has(y.id)), to = y.go && s.get(y.go); return h('div.st-step', { key: y.id, class: mine.has(y.id) && 'on' }, h('button.ck', { role: 'checkbox', 'aria-checked': mine.has(y.id), 'aria-label': y.t, disabled: lock, onclick: () => tick(y) }, h('span.so-check', { class: mine.has(y.id) && 'on' }, icon('check'))), h('button.t', { disabled: lock && !to, onclick: async () => { if (!to) tick(y); else if (to.kind === 'deck') (await import('./study-cards.mjs')).openDeck(app, to.id); else (await import('./study-quiz.mjs')).openQuiz(app, to.id); } }, h('b', { 'data-no-hans': '' }, y.t), to && h('small', icon(to.kind === 'deck' ? 'layers' : 'list-checks', 14), h('span.so-clip', { 'data-no-hans': '' }, to.title))), also.length > 0 && h('span.also', { 'aria-label': also.map((p) => name(p.id)).join('、') + '做完了' }, also.slice(0, 3).map((p) => avatar(p, 24)))); };
      const often = st.filter((y) => y.w), once = st.filter((y) => !y.w); v.foot(lock || st.length ? null : btn('加要做的事', () => editPlan(app, x), { kind: 'main', block: true, icon: 'plus' }));
      return [lockBar(app), h('header.st-qh', { key: 'h' }, h('h2', { 'data-no-hans': '' }, x.title), h('p', x.state === 'done' ? '達成了' : [x.data.end && time.date(time.fromKey(x.data.end)), until(x, s.now())].filter(Boolean).join('・'))), st.length > 0 && h('div.st-card2', { key: 'p' }, lanes(app, x, mon, name, 8)),
        x.data.week && section('這週 ' + mins(x.data.week), { key: 'wk' }, h('div.st-card2', h('span.st-lanes', app.room.people.filter((p) => app.room.direct || p.me || people.includes(p)).sort((a, b) => !!b.me - !!a.me).slice(0, 8).map((p) => { const map = minutes(logs, p.id, days[0], days[6]), k = time.dayKey(s.now()); map.set(k, D.today(p.id)); const n = sum(map); return h('span', { key: p.id, class: p.me && 'me' }, h('small.so-clip', { 'data-no-hans': '' }, name(p.id)), h('i', h('i', { style: { width: Math.min(100, (n / x.data.week) * 100) + '%' } })), h('em', mins(n))); })))),
        often.length > 0 && section('每週', { key: 'of' }, h('div.st-steps', often.map(line))), once.length > 0 && section('要做的事', { key: 'on' }, h('div.st-steps', once.map(line)))];
    });
    const toCalendar = app.run(async (x) => {
      const cal = new MiniStore(app.room.id, 'calendar'); await cal.open();
      try { const patch = { title: x.title, due: time.fromKey(x.data.end), data: { tz: TZ(), plan: x.id, allDay: true, start: x.data.end, end: null, remind: 1440 } }, old = cal.list('event').find((e) => e.data.plan === x.id), e = old ? await cal.save(old.id, patch, { force: true }) : await cal.add('event', patch); booked(app, e, old); } finally { cal.close(); }
    });
  });
}
async function editPlan(app, x) {
  const s = app.store, f = { t: x?.title || '', end: x?.data.end || '', week: x?.data.week || 0, steps: structuredClone(x?.data.steps || []) }, first = JSON.stringify(f), ver = x?.ver; let err = '', out = null, done_ = false;
  const things = [...s.list('deck').map((y) => [y.id, '單字卡：' + y.title]), ...s.list('quiz').map((y) => [y.id, '題庫：' + y.title])];
  await new Promise((ok) => app.push((v) => {
    v.on(() => ok()); v.title(x ? '改計畫' : '新計畫'); v.guard = async () => done_ || JSON.stringify(f) === first || app.stage.confirm({ title: '還沒存好', text: '離開的話，剛剛改的不會留下來。', ok: '離開', danger: true });
    v.draw(() => {
      v.foot(btn(x ? '儲存' : '建立', app.run(async () => { const t = f.t.trim(); if (!t) { err = '還沒寫目標'; v.redraw(); v.body.scrollTop = 0; return; } const p = { title: t, data: { end: f.end || null, week: f.week || null, steps: f.steps } }; const y = x ? await s.save(x.id, p) : await s.add('plan', p); out = y.id; done_ = true; v.close(); }), { kind: 'main', block: true }));
      return [field('目標', input({ value: f.t, max: 80, placeholder: '考過 N3', oninput: (t) => { f.t = t; err = ''; } }), { key: 't', error: err }), field('到哪天', input({ type: 'date', value: f.end, max: undefined, onchange: (t) => { f.end = t; } }), { key: 'e' }), h('div.st-lines.pad', { key: 'w' }, h('div.st-line', h('span', '每週幾分鐘'), stepper(f.week, (n) => { f.week = n; v.redraw(); }, { min: 0, max: 5000, step: 30, label: '每週幾分鐘' }))),
        h('div.st-edit', { key: 'l' }, f.steps.map((y) => h('button', { key: y.id, onclick: () => one(y) }, h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, y.t), y.w && h('small', '每週')), icon('chevron-right', 16)))), f.steps.length < 60 && h('button.st-addq', { key: 'a', onclick: () => one() }, icon('plus', 19), '加要做的事')];
    });
    function one(y) {
      const q = y ? { ...y } : { id: uid4(), t: '', w: false, go: '' };
      const l = app.stage.sheet({ title: y ? '改這一項' : '要做的事', focus: true, body: () => [field(null, input({ value: q.t, max: 60, label: '要做的事', placeholder: '每天 20 個單字', oninput: (t) => { q.t = t; } }), { key: 't' }), h('div.st-line', { key: 'w' }, h('span', '每週都要'), toggle(!!q.w, (k) => { q.w = k; }, '每週都要')), things.length > 0 && field('連到', select([['', '不用'], ...things], q.go || '', (k) => { q.go = k; }, { label: '連到' }), { key: 'g' })],
        foot: [y && btn(null, () => { f.steps = f.steps.filter((z) => z.id !== y.id); l.close(); v.redraw(); }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), !y && btn('再一項', () => put(true)), btn('好了', () => put(false), { kind: 'main' })] });
      const put = (again) => { const t = q.t.trim(); if (!t) { if (!again) l.close(); return; } const z = { id: q.id, t, ...(q.w && { w: true }), ...(q.go && { go: q.go }) }, i = f.steps.findIndex((k) => k.id === z.id); if (i < 0) f.steps.push(z); else f.steps[i] = z; v.redraw(); l.close(); if (again) setTimeout(() => one(), 260); };
    }
  }));
  return out;
}
