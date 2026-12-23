// 共同記憶：寫一頁、改一頁，和 AI 整理的建議。資料欄位見 memory.mjs。
import { h, btn, area, input, segmented, icon, time, name } from '../social/kit.mjs';
import { cache, prefs } from '../social/net.mjs';
import { askConsent, runAction } from '../social/actions.mjs';
import { marks } from './store.mjs';
import { pickPeople, oops } from './parts.mjs';
import { Shots, shotRow, myInk, signPad, dots, isDay } from './memory-kit.mjs';

export const KIND = { promise: '約定', past: '回憶', like: '喜好', day: '日子' };
export const kindOf = (x) => (KIND[x.data?.t] ? x.data.t : 'past');
const HINT = { promise: ['我們說好', '補充說明'], past: ['那天發生的事', '還記得什麼'], like: ['喜歡什麼', '補充說明'], day: ['這天是什麼日子', '補充說明'] };
const line = (t) => t.replace(/\s+/g, ' ').trim();

/** 開一頁來寫。x＝改這一頁；quote＝從聊天收進來的 { p, day, text, pic, pics, from }（pic＝照片的 data URL；pics＝已經在共享空間的照片；from＝從哪個願望來的）。回傳寫好的那一頁的編號 */
export async function write(app, { x = null, quote = null } = {}) {
  const s = app.store, r = app.room, box = cache('memory.draft.' + r.id), old = !x && !quote ? box.get() : null, long = quote && [...quote.text].length > 60;
  const f = x ? { t: kindOf(x), title: x.title, body: x.body, day: x.data.day || '', whose: x.data.whose || '', who: x.data.who || [], quote: x.data.quote || null }
    : quote ? { t: 'past', title: long ? '' : line(quote.text), body: long ? quote.text.slice(0, 2000) : '', day: quote.day, whose: '', who: [], quote: quote.text && quote.p ? { p: quote.p, day: quote.day, text: quote.text.slice(0, 300) } : null }
      : { t: 'promise', title: '', body: '', day: '', whose: '', who: [], quote: null, ...old };
  const shots = new Shots(x?.data.pics || quote?.pics, 6); if (quote?.pic) shots.list.push({ data: quote.pic, name: '照片.jpg' }); let sent = false, wrong = '';
  const v = app.push((v) => {
    v.title(x ? '修改' : '寫一頁'); v.el.classList.add('mem-form');
    const keep = () => { if (!x && !quote && !sent) box.set(f.title || f.body ? { ...f, quote: null } : null); };
    const change = (k) => (t) => { f[k] = t; if (wrong) { wrong = ''; v.redraw(); } keep(); };
    v.on(() => { if (!x && !quote && !sent && (f.title || f.body)) app.toast('草稿已保留'); });
    const done = app.run(async () => {
      const title = line(f.title), body = f.body.trim(); wrong = !title ? '先寫一句話' : f.t === 'day' && !isDay(f.day) ? '選一下日期' : ''; if (wrong) { v.redraw(); return; }
      let mine = true; if (!x) { mine = myInk() || (prefs.peek('memory.typed') ? true : await signPad(app.stage)); if (!mine) return; if (mine === true) prefs.set('memory.typed', true); }
      const pics = await shots.up(r.id), dated = f.t === 'past' || f.t === 'day';
      const data = { t: f.t, day: dated && f.day ? f.day : null, whose: f.t === 'like' && f.whose ? f.whose : null, pics: pics.length ? pics : null, who: !r.direct && f.who.length ? f.who : null, quote: f.quote, ...(quote?.from && { from: quote.from }) };
      try {
        const tell = (id, t) => r.people.length > 1 && app.share({ id }, t + title).catch(() => {});   // 發一張卡片到聊天，對方才知道有一頁在等他
        if (x) { const again = marks(x, 'agree').some((m) => m.p !== app.me); await s.save(x.id, { title, body, data }); if (again) tell(x.id, '改過了，請再簽一次：'); if (myInk() && marks(s.get(x.id), 'agree').some((m) => m.p === app.me && m.v === true)) s.mark(x.id, 'agree', myInk()).catch(() => {}); }   // 改內容＝我重新簽過，換成手寫的那個
        else { const p = s.add('memory', { title, body, data }); const id = p.id; await p; if (mine !== true) s.mark(id, 'agree', mine).catch(() => {}); tell(id, r.direct ? '等你簽名：' : '等大家簽名：'); sent = true; box.set(null); v.close(id); return; }
        sent = true; v.close(x.id);
      } catch (e) { oops(app, () => v.redraw())(e); }
    });
    v.foot(btn(x ? '儲存' : '簽名送出', done, { kind: 'main', icon: x ? null : 'signature' }));
    v.draw(() => [
      segmented(Object.entries(KIND), f.t, (t) => { f.t = t; if (t === 'past' && !f.day) f.day = time.dayKey(); keep(); v.redraw(); }, { label: '種類', key: 'kind' }),
      h('div.mem-paper', { key: 'paper' },
        area({ key: 'title', value: f.title, max: 120, rows: 1, tall: 300, placeholder: HINT[f.t][0], label: '這一頁的話', oninput: change('title') }),
        area({ key: 'body', value: f.body, max: 2000, rows: 4, tall: 420, placeholder: HINT[f.t][1], label: '補充', oninput: change('body') }),
        f.quote && f.quote.text !== f.title && f.quote.text !== f.body && h('blockquote.mem-quote', { key: 'quote' }, h('p', { 'data-no-hans': '' }, f.quote.text), h('footer', name(r.nameOf(f.quote.p)), h('span.mk-num', dots(f.quote.day)))),
        shotRow(app, shots, () => v.redraw())),
      wrong && h('p.mem-wrong', { key: 'wrong', role: 'alert' }, wrong),
      (f.t === 'past' || f.t === 'day') && h('label.mem-opt', { key: 'day' }, h('span', '日期'), input({ type: 'date', value: f.day, onchange: change('day'), label: '日期' })),
      f.t === 'like' && h('div.mem-opt.tall', { key: 'whose' }, h('span', '誰的'), pickPeople(r, f.whose ? [f.whose] : [], (ids) => { f.whose = ids[0] || ''; keep(); v.redraw(); }, { one: true })),
      !r.direct && h('button.mem-opt', { key: 'who', onclick: () => pickWho() }, h('span', '簽名的人'), h('b', f.who.length ? f.who.length + ' 位' : '全部成員'), icon('chevron-right')),
      x && marks(x, 'agree').some((m) => m.p !== app.me) && h('p.so-note', { key: 'note', style: { margin: '16px 24px 0' } }, '修改內容後，其他人需重新簽名。')
    ]);
    const pickWho = () => { let on = [...f.who]; const l = app.stage.sheet({ title: '簽名的人', body: () => pickPeople(r, on, (ids) => { on = ids; l.redraw(); feet(); }), foot: [] }), feet = () => l.foot(btn('全部成員', () => { f.who = []; l.close(); keep(); v.redraw(); }), btn('選好了', () => { f.who = on.some((id) => id !== app.me) ? [...new Set([app.me, ...on])] : []; l.close(); keep(); v.redraw(); }, { kind: 'main', disabled: !on.some((id) => id !== app.me) })); feet(); };
  });
  if (!x && !quote) setTimeout(() => v.alive && v.body.querySelector('textarea')?.focus({ preventScroll: true }), 340);
  return (await v.done) || null;
}

// ---------- AI 整理：只給建議，一條一條按了才改 ----------
const usable = (app, t) => { const ok = (id) => !!app.store.get(id); return t && (t.t === 'kind' ? ok(t.id) && KIND[t.kind] && kindOf(app.store.get(t.id)) !== t.kind : t.t === 'day' ? ok(t.id) && isDay(t.day) && app.store.get(t.id).data.day !== t.day : t.t === 'merge' ? Array.isArray(t.ids) && t.ids.length > 1 && t.ids.every(ok) && typeof t.title === 'string' && !!t.title.trim() : false); };
export async function tidy(app) {
  if (!await askConsent(app.stage, { room: app.room.id, feature: 'memory', nameOf: (id) => app.room.nameOf(id) })) return;
  const n = app.store.list('memory').length, r = await runAction(app.stage, 'memory-tidy', { scope: app.room.id, title: '整理共同記憶', about: n + ' 頁', payload: { room: app.room.id } }); if (!r) return;
  advise(app, Array.isArray(r.data?.tips) ? r.data.tips.slice(0, 20) : []);
}
/** 建議的一頁：左邊現在的樣子，右邊改成什麼 */
export function advise(app, tips) {
  const s = app.store; let list = tips.filter((t) => usable(app, t)); const all = list.length; let used = 0;
  app.push((v) => {
    v.title('整理建議');
    const gone = (t) => { list = list.filter((x) => x !== t); v.redraw(); };
    const use = (t) => app.run(async () => {
      try {
        if (t.t === 'kind') await s.save(t.id, { data: { t: t.kind } });
        else if (t.t === 'day') await s.save(t.id, { data: { day: t.day } });
        else {   // 合併：寫成新的一頁，舊的收回我的簽名；我提議的順便撤回
          const olds = t.ids.map((id) => s.get(id)), pics = [...new Set(olds.flatMap((x) => x.data.pics || []))].slice(0, 6), first = olds.find((x) => x.data.day);
          const p = s.add('memory', { title: line(t.title).slice(0, 120), body: String(t.body || '').slice(0, 4000), data: { t: kindOf(olds[0]), day: first?.data.day || null, pics: pics.length ? pics : null } }); await p;
          if (myInk()) await s.mark(p.id, 'agree', myInk());
          for (const x of olds) { await s.mark(x.id, 'pass', { t: '合併到「' + line(t.title).slice(0, 40) + '」' }); if (x.author === app.me) await s.drop(x.id); }
        }
        used++; gone(t);
      } catch (e) { oops(app, () => v.redraw())(e); }
    });
    const side = (label, ...kids) => h('div', h('small', label), kids), day = (d) => h('b.mk-num', d ? dots(d) : '沒有日期');
    v.draw(() => (!list.length ? h('div.mem-done', { key: 'done' }, h('h2', all ? '整理好了' : '沒有要改的'), used > 0 && h('p', '改過的頁需重新簽名'), btn('回到冊子', () => v.close(), { kind: 'main' })) : list.map((t) => h('article.mem-tip', { key: t.t + (t.id || t.ids.join()) },
      t.t === 'merge' ? [side('合併', t.ids.map((id) => h('p', { 'data-no-hans': '' }, s.get(id).title))), side('變成一頁', h('h3', { 'data-no-hans': '' }, t.title), t.body && h('p', { 'data-no-hans': '' }, t.body))]
        : [h('h3', { 'data-no-hans': '' }, s.get(t.id).title), h('div.mem-swap', t.t === 'kind' ? [h('b', KIND[kindOf(s.get(t.id))]), icon('arrow-right'), h('b.to', KIND[t.kind])] : [day(s.get(t.id).data.day), icon('arrow-right'), h('span.to', day(t.day))])],
      t.why && h('p.why', { 'data-no-hans': '' }, String(t.why).slice(0, 120)),
      h('div.so-btns', btn('略過', () => gone(t), { small: true }), btn('套用', use(t), { small: true, kind: 'soft' }))))));
  });
}
