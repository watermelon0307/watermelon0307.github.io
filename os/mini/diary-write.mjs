// 日記：開一本新的、寫一頁、改一頁。資料欄位見 diary.mjs。
import { h, btn, icon, input, time } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { oops } from './parts.mjs';
import { Shots, shotRow } from './memory-kit.mjs';

export const SKY = { sun: ['sun', '晴'], cloud: ['cloud', '陰'], rain: ['cloud-rain', '雨'], wind: ['wind', '風'], snow: ['snowflake', '雪'] };
export const MOOD = { calm: '平靜', glad: '開心', hope: '期待', miss: '想念', tired: '累', low: '低落', cross: '煩' };
const MODES = [['swap', '交換日記', '兩邊寫好才打開'], ['join', '共同日記', '一起寫在同一本']];

/** 開一本新的；回傳編號 */
export async function create(app) {
  let mode = 'swap', title = '';
  const v = app.push((v) => {
    v.title('開一本日記');
    v.foot(btn('開始寫', app.run(async () => { const p = app.store.add('book', { title: title.trim() || MODES.find((m) => m[0] === mode)[1], data: { mode } }); await p; v.close(p.id); }), { kind: 'main' }));
    v.draw(() => [h('div.di-modes', { key: 'modes', role: 'radiogroup', 'aria-label': '寫法' }, MODES.map(([k, t, sub]) => h('button', { key: k, role: 'radio', 'aria-checked': k === mode, onclick: () => { mode = k; v.redraw(); } }, h('span.di-open', { class: k === 'join' && 'one', 'aria-hidden': 'true' }, h('i'), k === 'swap' && h('i')), h('b', t), h('small', sub)))),
      h('label.di-name', { key: 'name' }, h('span', '名字'), input({ value: title, max: 30, placeholder: MODES.find((m) => m[0] === mode)[1], label: '日記本的名字', oninput: (t) => { title = t; } })),
      h('p.so-note', { key: 'n', style: { margin: '14px 24px 0' } }, '開始後不能更換寫法')]);
  });
  return (await v.done) || null;
}

/** 寫 day 這一天；x＝改這一頁。寫好了回傳編號 */
export async function compose(app, b, day, x) {
  const s = app.store, swap = b.data.mode === 'swap', box = cache('diary.draft.' + b.id + '.' + (swap ? day : 'new')), f = { body: '', sky: '', mood: '', ...(x ? { body: x.body, sky: x.data.sky || '', mood: x.data.mood || '' } : box.get()) };
  const shots = new Shots(x?.data.pics, 1), d = time.fromKey(day); let sent = false;
  const v = app.push((v) => {
    v.el.classList.add('di-write'); v.title(x ? '修改' : b.title);
    const keep = () => { if (!x) box.set(f.body || f.sky || f.mood ? f : null); foot(); };
    v.on(() => { if (!x && !sent && f.body.trim()) app.toast('草稿已保留'); });
    const done = app.run(async () => {
      const body = f.body.trim(); if (!body && !shots.list.length) return;
      try {
        const pics = await shots.up(app.room.id), data = { sky: f.sky || null, mood: f.mood || null, pics: pics.length ? pics : null };
        let id = x?.id; if (x) await s.save(id, { body, data }); else { const p = s.add('entry', { parent: b.id, slot: day + (swap ? '' : '~' + Math.random().toString(36).slice(2, 8)), body, data }); id = p.id; await p; box.set(null); if (swap) await s.sync().catch(() => {}); }   // 對方那一頁這時候才拿得到
        sent = true; v.close(id);
      } catch (e) { if (e.code === 'LINK_ALREADY') { sent = true; box.set(null); v.close(); } oops(app, () => v.redraw())(e); }
    });
    const foot = () => v.foot(btn(x ? '儲存' : swap ? '寫好了' : '寫進日記', done, { kind: 'main', disabled: !f.body.trim() && !shots.list.length }));
    // 紙面跟著字長高；橫線的間隔跟行高一樣，字會坐在線上
    const grow = (el) => { el.style.height = 'auto'; el.style.height = Math.max(el.scrollHeight, 34 * 9) + 'px'; };
    v.draw(() => { foot(); return [
      h('div.di-top', { key: 'top' }, h('b.mk-num', String(new Date(d).getDate())), h('span', +day.slice(5, 7) + ' 月', h('small', time.weekday(d))),
        h('div.di-sky', { role: 'radiogroup', 'aria-label': '天氣' }, Object.entries(SKY).map(([k, [g, t]]) => h('button', { key: k, role: 'radio', 'aria-checked': f.sky === k, 'aria-label': t, onclick: () => { f.sky = f.sky === k ? '' : k; keep(); v.redraw(); } }, icon(g))))),
      h('div.di-mood', { key: 'mood', role: 'radiogroup', 'aria-label': '心情' }, Object.entries(MOOD).map(([k, t]) => h('button', { key: k, role: 'radio', 'aria-checked': f.mood === k, onclick: () => { f.mood = f.mood === k ? '' : k; keep(); v.redraw(); } }, h('span', t)))),
      h('div.di-sheet', { key: 'sheet' }, h('textarea', { key: 'body', value: f.body, maxlength: 12000, placeholder: '今天…', 'aria-label': '內容', ref: (el) => requestAnimationFrame(() => el.isConnected && grow(el)), oninput: (e) => { f.body = e.currentTarget.value; grow(e.currentTarget); keep(); } })),
      h('div.di-add', { key: 'pic' }, shotRow(app, shots, () => v.redraw()))]; });
  });
  setTimeout(() => v.alive && !x && v.body.querySelector('textarea')?.focus({ preventScroll: true }), 340);
  return (await v.done) || null;
}
