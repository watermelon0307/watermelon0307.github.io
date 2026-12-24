// 寫一件記憶、改一件記憶。畫面就是一張還沒印的說明牌：每一格對應掛上去之後的位置。
import { h, btn, chips, select, input, area, list, row, time } from '../../social/kit.mjs';
import { runAction, askConsent } from '../../social/actions.mjs';
import { pickPeople } from '../parts.mjs';
import { draft, shotRow, sendShots, dateBox, called, awaits, say, frozen, changed, crossed, blend } from '../keep.mjs';
import { Wall, SEASONS, MOODS, parts, when } from './data.mjs';

const clean = (t) => String(t || '').replace(/\s+/g, ' ').trim();
const line = (label, control, o = {}) => h('div.mem-line', { key: label, class: o.tall && 'tall' }, h('span.k', label), h('div.c', control));

/** x＝要改的那一件；differ＝「我記得的不太一樣」 */
export function openEdit(app, x = null, { differ = false } = {}) {
  const w = new Wall(app), me = app.me, base = x ? { title: x.title, body: x.body, ...x.data } : {}, p = parts(base), here = app.room.people.map((q) => q.id), year = new Date(app.store.now()).getFullYear();
  const start = { title: base.title || '', body: base.body || '', about: !!base.date && !p.d || (!!x && !base.date), date: p.d ? base.date : '', year: p.y ? String(p.y) : x ? '' : String(year), rough: base.rough || (p.m && !p.d ? String(p.m) : ''), place: base.place || '', mood: base.mood || '', shots: (base.photos || []).map((q) => ({ ...q })), who: base.who || here };
  return app.push((v) => {
    let f = { ...start }, both = false, other = '', dirty = false, sent = false; const d = draft('memory:' + app.room.id + (x ? ':' + x.id : '')); v.on(d.stop);
    const set = (patch, show = true) => { Object.assign(f, patch); dirty = true; d.save({ ...f, other, both }); if (show) v.redraw(); };
    v.el.classList.add('mem', 'mem-write'); v.title(differ ? '我記得的是' : x ? '改一下' : '記下一件事');
    d.load().then((old) => { if (!old || !v.alive || dirty) return; const { left, at, other: o2, both: b2, ...rest } = old; void at; f = { ...f, ...rest, shots: rest.shots?.length ? rest.shots : f.shots }; other = o2 || ''; both = differ && !!b2; v.redraw(); app.toast(left ? '接著上次寫的。有 ' + left + ' 張照片留在另一台裝置，要重新放' : '接著上次寫的', { action: { label: '重寫', run: () => { d.clear(); f = { ...start }; other = ''; both = false; v.redraw(); } } }); });
    const need = () => (x ? w.need(x) : f.who.filter((id) => here.includes(id))).filter((id) => id !== me);
    const ship = app.run(async () => {
      const title = clean(f.title); if (!title) throw new Error('先給這件事一個名字。'); if (both && !other.trim()) throw new Error('寫下你記得的樣子。');
      const go = need(), done = () => { sent = true; d.clear(); v.close(); app.toast(go.length ? '寫好了，' + awaits(go.map((id) => called(app, id))) : '掛到牆上了'); };
      const now = x && app.store.get(x.id); if (x && !now) throw new Error('這一件剛剛被拿下來了。');
      if (both) { await app.store.save(x.id, { data: { two: { of: now.data.two?.of || now.editor || now.author, by: me, body: other.trim() } } }); return done(); }
      const date = f.about ? f.year && /^\d{1,2}$/.test(f.rough) ? f.year + '-' + f.rough.padStart(2, '0') : f.year : f.date, rough = f.about && !/^\d{1,2}$/.test(f.rough) ? clean(f.rough).slice(0, 12) : '';
      const photos = await sendShots(app.room.id, f.shots); d.save({ ...f });
      const item = { title: title.slice(0, 60), body: f.body.trim(), data: { date: date || null, rough: rough || null, place: clean(f.place).slice(0, 40) || null, mood: clean(f.mood).slice(0, 12) || null, photos: photos.length ? photos : null, who: f.who.includes(me) || x ? f.who : [me, ...f.who], ...(x?.data.two && f.body.trim() !== x.body ? { two: null } : {}) } };
      if (!v.alive) return; if (!x) { await app.store.add('memory', item); return done(); }
      const patch = changed(x, item), at = app.store.get(x.id), dd = patch.data; if (!at) throw new Error('這一件剛剛被拿下來了。');
      if (dd && ('date' in dd || 'rough' in dd)) Object.assign(dd, { date: item.data.date, rough: item.data.rough });   // 日子和大概的說法是同一格
      if (dd && 'photos' in dd) { const all = blend(x.data.photos, item.data.photos, at.data.photos).slice(0, 9); dd.photos = all.length ? all : null; }
      const hit = crossed(x, at, patch).filter((k) => k !== 'data.photos' && k !== 'data.two');
      if (hit.length) { const go = await pickOne(app, at, item, hit); if (!go || !v.alive) return; if (go === 'theirs') for (const k of hit) if (k.startsWith('data.')) delete dd[k.slice(5)]; else delete patch[k]; }
      if (dd && !Object.keys(dd).length) delete patch.data;
      if (!Object.keys(patch).length) { sent = true; d.clear(); v.close(); return; }
      await app.store.save(x.id, patch); done();
    });
    v.on(() => { if (sent) return; app.stage.toastEl.classList.remove('on'); if (dirty) app.toast('草稿留著了'); });
    v.draw(() => {
      const go = need(), months = SEASONS.map((t) => [t, t]);
      v.foot(btn(both ? '並排放好' : go.length ? say`請${go.length === 1 ? called(app, go[0]) : '大家'}看看` : x ? '存起來' : '掛上去', ship, { kind: 'main', block: true }));
      const way = differ && x.body && !x.data.two ? h('div.kp-tabs.mem-way', { key: 'way', role: 'tablist', 'aria-label': '怎麼留' }, [[false, '改成我記得的'], [true, '兩種都留著']].map(([k, t]) => h('button', { key: String(k), role: 'tab', 'aria-selected': both === k, onclick: () => { both = k; set({}); } }, t))) : null;
      if (both) return [way, h('div.mem-form', { key: 'both' }, h('section.mem-had', h('h3', say`${called(app, x.editor || x.author)}記得的`), h('p.mem-body', { 'data-no-hans': '' }, x.body)), line('你記得的', area({ key: 'other', value: other, max: 3000, rows: 5, tall: 520, placeholder: '那天在你眼裡是什麼樣子', label: '你記得的', oninput: (t) => { other = t; set({}, false); } }), { tall: true }))];
      return [way, h('div.mem-form', { key: 'form' },
        h('div.shots', shotRow(app.stage, f.shots, (shots) => set({ shots }))),
        h('div.name', h('textarea', { key: 'title', rows: 1, value: f.title, maxlength: 60, placeholder: '一起看了花火', 'aria-label': '這件事的名字', ref: (el) => requestAnimationFrame(() => grow(el)), onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) e.preventDefault(); }, oninput: (e) => { grow(e.currentTarget); set({ title: e.currentTarget.value }, false); } })),
        line('時間', [!f.about ? dateBox(f.date, (t) => set({ date: t })) : h('div.about', select([['', '不記得哪一年'], ...Array.from({ length: 60 }, (_, i) => [String(year - i), year - i + ' 年'])], f.year, (t) => set({ year: t }), { label: '哪一年' }), chips(months, f.rough, (t) => set({ rough: f.rough === t ? '' : t }), { label: '大概什麼時候' }), input({ key: 'rough', value: /^\d{1,2}$/.test(f.rough) ? f.rough + ' 月' : f.rough, max: 12, placeholder: '或自己寫，例如畢業前', label: '大概什麼時候', oninput: (t) => set({ rough: (/^\s*(\d{1,2})\s*月?\s*$/.exec(t) || [])[1] || t }, false) })),
          h('button.mem-flip', { onclick: () => set({ about: !f.about }) }, f.about ? '我記得是哪一天' : '不記得哪一天')], { tall: f.about }),
        line('地點', input({ key: 'place', value: f.place, max: 40, placeholder: '在哪裡', label: '地點', oninput: (t) => set({ place: t }, false) })),
        !app.room.direct && line('在場', pickPeople(app.room, f.who, (who) => { if (!x || w.mayEdit(x)) set({ who: who.includes(me) ? who : [me, ...who] }); }), { tall: true }),
        line('心情', [input({ key: 'mood', value: f.mood, max: 12, placeholder: '一個詞', label: '心情', oninput: (t) => set({ mood: t }, false) }), h('div.mem-moods', chips(MOODS.map((t) => [t, t]), f.mood, (t) => set({ mood: f.mood === t ? '' : t }), { line: true, label: '常用的詞' }))], { tall: true }),
        line('經過', area({ key: 'body', value: f.body, max: 4000, rows: 5, tall: 560, placeholder: '那天發生了什麼', label: '經過', oninput: (t) => set({ body: t }, false) }), { tall: true }))];
    });
  });
}
/** 我還在寫，對方先改了同一格：兩個都擺出來，挑一個。關掉就回去繼續寫 */
function pickOne(app, now, item, hit) {
  const name = called(app, now.editor || now.author), NAME = { title: '名字', body: '經過', 'data.date': '時間', 'data.rough': '時間', 'data.place': '地點', 'data.mood': '心情', 'data.who': '在場' }, rows = [...new Set(hit.map((k) => NAME[k] || '內容'))];
  const text = { 名字: (q) => q.title, 經過: (q) => q.body, 時間: (q) => when(q.data), 地點: (q) => q.data.place, 心情: (q) => q.data.mood, 在場: (q) => (q.data.who || []).map((id) => called(app, id)).join('、') }, cell = (who, t) => h('p', h('small', { 'data-no-hans': '' }, who), h('span', { 'data-no-hans': '' }, t || '空白'));
  const l = app.stage.sheet({ title: say`${name}剛剛也改了`, body: h('div.mem.mem-cross', rows.map((k) => h('section', { key: k }, h('h3', k), cell(name, text[k]?.(now)), cell('我', text[k]?.(item))))), foot: [btn(say`用${name}的`, () => l.close('theirs')), btn('用我的', () => l.close('mine'), { kind: 'main' })] }); return l.done;
}
const grow = (el) => { if (!el.isConnected) return; el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };

// ---------- 從聊天裡找回來 ----------
/** 挑一段時間，讓 AI 列出可以記下的事；要留哪幾件自己勾。勾了也只是提出來，一樣要大家點頭 */
export async function fromChat(app) {
  if (frozen(app)) return; const st = app.stage, now = app.store.now(), spans = [[3, '最近三天'], [7, '最近一週'], [30, '最近一個月']]; let days = 7;
  const l = st.sheet({ title: '從聊天裡找回來', body: () => [h('p.so-lead', { style: { marginBottom: '16px' } }, '看過這段時間的聊天，列出幾件可以記下的事。要留哪些由你挑。'), chips(spans, days, (n) => { days = n; l.redraw(); }, { label: '哪一段時間' })], foot: () => btn('找找看', () => l.close('go'), { kind: 'main' }) });
  if ((await l.done) !== 'go') return;
  let items; try {
    if (!await askConsent(st, { room: app.room.id, feature: 'memory' })) return;
    const r = await runAction(st, 'memory', { scope: app.room.id, title: '從聊天裡找回憶', about: spans.find(([n]) => n === days)[1] + '的聊天', payload: { room: app.room.id, from: new Date(now - days * 864e5).toISOString(), to: new Date(now).toISOString() } }); if (!r) return;
    items = (Array.isArray(r.data?.items) ? r.data.items : []).map((i) => ({ title: clean(i.title).slice(0, 60), body: String(i.body || '').trim().slice(0, 2000), date: Number.isNaN(time.fromKey(i.day || i.date)) ? '' : i.day || i.date })).filter((i) => i.title).slice(0, 12);
  } catch (e) { st.fail(e); return; }
  if (!items.length) { st.toast('這段時間沒有找到可以記下的事。'); return; }
  const had = new Set(app.store.list('memory').map((x) => x.title + (x.data.date || ''))); let on = items.filter((i) => !had.has(i.title + i.date));
  const pick = st.sheet({ title: '要記下哪幾件', full: items.length > 5, body: () => list(items.map((i, n) => row({ key: n, wrap: true, title: i.title, sub: [when(i), i.body].filter(Boolean).join('　'), checked: on.includes(i), onclick: () => { on = on.includes(i) ? on.filter((q) => q !== i) : [...on, i]; pick.redraw(); foot(); } }))) });
  const foot = () => pick.foot(btn(on.length ? '提出 ' + on.length + ' 件' : '先不用', st.run(async () => {
    for (const i of items) if (on.includes(i)) { await app.store.add('memory', { title: i.title, body: i.body, data: { ...(i.date ? { date: i.date } : {}), who: app.room.people.map((p) => p.id) } }); on = on.filter((q) => q !== i); pick.redraw(); }
    pick.close();
  }), { kind: 'main' })); foot();
}
