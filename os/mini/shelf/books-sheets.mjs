// 閱讀清單的面板：加一本、改一本、記頁數、排進度、讀完打分數、找全部的書。
import { h, btn, iconBtn, textBtn, icon, input, area, field, list, row, switchRow, time } from '../../social/kit.mjs';
import { rate } from '../../den/lib/bits.mjs';
import { boot, find } from '../../den/lib/store.mjs';
import { pickWorks } from '../../den/lib/works.mjs';
import { addOnce, commit, copyCover, dayField, draft, forget, live, pair, photo, seg } from './base.mjs';
import { dyeOf } from './binding.mjs';
import { seal, stamp } from './ink.mjs';
import { seedOf } from './poster.mjs';
import { offCalendar, toCalendar } from './plan.mjs';
import { inkOf } from './books-desk.mjs';
import { WEEK, bookId, common, cover, nextNo, pageText, pct, perDay, rec, readToc, rhythm, same, setPage, steps, today, total } from './book.mjs';

const tidy = (t) => String(t || '').replace(/\s+/g, ' ').trim(), whole = (t, most) => Math.min(most, Math.max(0, parseInt(String(t).replace(/\D/g, ''), 10) || 0));

// ---------- 加一本、改一本 ----------
/** 加好了回傳那一本的 id，取消回 null */
export async function editBook(app, x, start) {
  const s = app.store, saved = !x && !start ? draft('books.' + app.room.id) : null, f = { title: '', body: '', by: '', pages: '', u: '', pub: '', y: '', art: 0, pic: null, dye: null, now: 'want', ...(x ? { title: x.title, body: x.body, ...x.data, u: x.data.u || '', ...start } : start || saved?.get() || {}) }, kept = f.pic;
  let more = !!(x || f.pub || f.y || f.body), dirty = false, done = false, hint = null, late = 0; const set = (k, v) => { f[k] = v; dirty = true; saved?.set({ ...f }); };
  const soon = () => { clearTimeout(late); late = setTimeout(() => { hint = x ? null : find({ title: f.title, alt: '' }).find((w) => !w.private && ['novel', 'manga', 'other'].includes(w.kind)) || null; l.redraw(); }, 260); }; if (!x) boot().then(() => l.redraw(), () => {});
  const shown = () => ({ title: tidy(f.title) || '書名', data: { ...f } });
  const l = app.stage.sheet({ title: x ? '改書的資料' : '加書', full: true, focus: x ? false : '#books-title', onClose: () => { clearTimeout(late); if (!done && x && dirty) app.toast('改的還沒存', { action: { label: '接著改', run: () => editBook(app, x, f) } }); }, body: () => { const t = readToc(f.body); return [
    h('div.books-form', { key: 'cv' }, cover(shown(), 96), h('span', btn('換一種書封', () => { if (f.pic) { set('pic', null); set('dye', null); } else set('art', (+f.art || 0) + 1); l.redraw(); }, { small: true, icon: 'refresh' }), btn(f.pic ? '換照片' : '拍封面', app.run(async () => { const p = await photo(app, { ratio: 2 / 3, title: '裁成封面', side: 640 }); if (!p) return; set('pic', p.id); set('dye', await dyeOf(p.data).catch(() => null)); l.redraw(); }), { small: true, icon: 'camera' }))),
    !x && !f.title && h('div.books-mine', { key: 'mine' }, list(row({ icon: 'library', tone: 't1', title: '從我的坑單挑', onclick: app.run(async () => { const got = await fromMine(app); if (!got) return; done = true; saved?.clear(); l.close(got.length > 1 ? null : got[0].id); if (got.length > 1) app.toast('帶進來 ' + got.length + ' 本'); }) }))),
    field('書名', area({ id: 'books-title', value: f.title, max: 120, rows: 1, label: '書名', placeholder: '百年孤寂', oninput: (v) => { set('title', v); soon(); } })),
    hint && !x ? h('button.books-hint', { key: 'hint', onclick: () => { Object.assign(f, { title: hint.title, by: hint.creator || '', y: hint.year ? String(hint.year) : '', pages: hint.unit === 'page' ? hint.total || '' : f.pages }); hint = null; dirty = true; l.redraw(); } }, icon('library'), h('span', '你的坑單有《' + hint.title + '》'), h('b', '照著填')) : null,
    field('作者', input({ value: f.by, max: 60, label: '作者', placeholder: '馬奎斯', oninput: (v) => set('by', v) })),
    f.u === 'pct' ? field('一共幾頁', h('p.books-pct', '用 % 記進度', textBtn('改用頁碼', () => { set('u', ''); l.redraw(); }))) : field('一共幾頁', h('div.books-pages', input({ value: f.pages || '', max: 5, mode: 'numeric', label: '一共幾頁', placeholder: '翻到最後一頁看頁碼', oninput: (v) => set('pages', v) }), textBtn('電子書用 %', () => { set('u', 'pct'); l.redraw(); }))),
    !x && field('什麼時候讀', seg([['want', '先放想讀'], ['now', '現在開始']], f.now, (k) => { set('now', k); l.redraw(); }, { name: 'books-now', label: '什麼時候讀' })),
    !more && textBtn('多寫一點', () => { more = true; l.redraw(); }, { key: 'more' }),
    more && [pair(field('出版社', input({ value: f.pub, max: 40, label: '出版社', oninput: (v) => set('pub', v) })), field('年份', input({ value: f.y, max: 9, mode: 'numeric', label: '年份', oninput: (v) => set('y', v) }))),
      field('目錄', area({ value: f.body, max: 1900, rows: 4, label: '目錄', placeholder: '1 馬康多\n35 冰塊\n62 失眠症', oninput: (v) => { set('body', v); soon(); } }), { hint: t.bad.length ? '這一行少了頁碼：' + t.bad[0].slice(0, 20) : t.list.length ? t.list.length + ' 章。筆記會照章節排，進度也停在一章的結尾。' : '一行一章，前面寫從第幾頁開始。' })]
  ]; }, foot: () => [btn(x ? '儲存' : '加進書單', app.run(async () => {
    const title = tidy(f.title); if (!title) { l.body.querySelector('#books-title')?.focus(); throw new Error('先寫書名。'); }
    const item = { title, body: String(f.body || '').trim(), data: { by: tidy(f.by) || null, pages: f.u === 'pct' ? null : whole(f.pages, 20000) || null, u: f.u === 'pct' ? 'pct' : null, pub: tidy(f.pub) || null, y: tidy(f.y) || null, art: +f.art || null, pic: f.pic || null, dye: f.pic ? f.dye || null : null } };
    if (x) { await commit(app, x, item); if (kept && kept !== f.pic) forget(kept); done = true; l.close(x.id); return; }
    const old = s.list('book', { where: (b) => same(b.title) === same(title) && (!item.data.by || !b.data.by || same(b.data.by) === same(item.data.by)) })[0]; let id = bookId(app.room.id, title, item.data.by);
    if (old) { const go = await app.stage.choose({ title: '書單裡有《' + old.title + '》了', items: [{ id: 'open', icon: 'book', title: '看那一本' }, { id: 'new', icon: 'plus', title: '這是另一本，還是要加' }] }); if (!go) return; if (go === 'open') { done = true; saved?.clear(); l.close(old.id); return; } id = undefined; }
    item.data.no = nextNo(app); if (f.now === 'now') item.data.from = today(app);
    const got = await addOnce(s, 'book', item, id); done = true; saved?.clear(); await (f.now === 'now' ? setPage(app, got, { n: 0 }) : s.mark(got.id, 'want')).catch(() => {}); l.close(got.id);
  }), { kind: 'main' })] });
  return (await l.done) || null;
}
/** 從我的坑單帶書進來。標成只有自己看得到的不會出現在清單裡 */
export async function fromMine(app) {
  const got = await pickWorks(app.stage, { max: 30, title: '從我的坑單挑書', ok: '帶進來', only: (w) => !w.private && ['novel', 'manga', 'other'].includes(w.kind) }); if (!got?.length) return null; const s = app.store, out = [];
  for (const w of got) {
    const old = s.list('book', { where: (b) => same(b.title) === same(w.title) })[0]; if (old) { out.push(old); continue; } const d = { by: w.creator || null, y: w.year ? String(w.year) : null, pages: w.unit === 'page' && +w.total ? Math.round(+w.total) : null, no: nextNo(app) };
    const c = await copyCover(app, w); if (c) { d.pic = c.id; d.dye = await dyeOf(c.data).catch(() => null); }   // 照片帶不過來就用布面
    const x = await addOnce(s, 'book', { title: w.title, data: d }, bookId(app.room.id, w.title, w.creator)); out.push(x); if (w.unit === 'page' && w.state === 'doing' && w.progress) await setPage(app, x, { n: +w.progress }).catch(() => {}); else if (w.state === 'done') await setPage(app, x, { done: true, day: (w.finished || '').length === 10 ? w.finished : undefined }).catch(() => {}); else await s.mark(x.id, 'want').catch(() => {});
  }
  return out;
}

// ---------- 記頁數 ----------
/** 讀到第幾頁。put(改法) 由呼叫的人存；start 先填好的頁碼 */
export async function askPage(app, x, put, start) {
  const r = rec(x, app.me), T = total(x), was = r.of ? r.me : r.n, now = today(app); let of = r.of, n = start ?? was, day = now, own = false, back = false;
  const top = () => of || T || 0, set = (m, typed) => { n = Math.max(0, Math.min(top() || 19999, Math.round(m))); if (!typed) l.redraw(); else { sum(); } }, words = () => { const d = common(x, of, n) - r.n; return !n ? '還沒翻開。' : top() && n >= top() ? '最後一頁，讀完了。' : d > 0 && r.n ? '比上次多 ' + d + (pct(x) ? '%' : ' 頁') + '。' : d < 0 ? '往回翻，後面的筆記會先收起來。' : top() && !pct(x) ? '還有 ' + (top() - n) + ' 頁。' : ''; }, sum = () => { const p = l.body.querySelector('.books-sum'); if (p) live.text(p, words() || '\u00a0'); };
  const l = app.stage.sheet({ title: '讀到哪了', body: () => [h('div.books-ask', { key: 'n' }, iconBtn('minus', '往前一頁', () => set(n - 1), { disabled: n <= 0 }), h('span', h('input', { type: 'text', inputmode: 'numeric', value: String(n || ''), placeholder: '0', maxlength: 5, 'aria-label': '讀到第幾頁', onfocus: (e) => e.currentTarget.select(), oninput: (e) => { const t = parseInt(e.currentTarget.value.replace(/\D/g, ''), 10); set(Number.isFinite(t) ? t : 0, true); } }), h('small', pct(x) ? '%' : top() ? '／' + top() + ' 頁' : '頁')), iconBtn('plus', '往後一頁', () => set(n + 1), { disabled: !!top() && n >= top() })),
    h('p.books-sum', { key: 's', 'aria-live': 'polite' }, words() || '\u00a0'),
    own ? h('div.books-own', { key: 'own' }, field('我這一本一共幾頁', input({ value: of || '', max: 5, mode: 'numeric', label: '我這一本一共幾頁', placeholder: String(T), oninput: (v) => { of = whole(v, 20000); if (of === T) of = 0; sum(); } }), { hint: '會照比例換算，跟大家的進度比得起來。' })) : back ? dayField('哪一天讀的', day, (v) => { day = v && v <= now ? v : now; l.redraw(); }, { max: now }) : null,
    h('div.books-odd', { key: 'odd' }, !back && !own ? textBtn(day === now ? '不是今天讀的' : time.date(time.fromKey(day)), () => { back = true; l.redraw(); }) : null, T && !pct(x) && !own && !back ? textBtn(of ? '我這本是 ' + of + ' 頁' : '我的版本頁數不一樣', () => { own = true; l.redraw(); }) : null)],
  foot: () => [btn('讀完了', app.run(async () => { l.close(); await put({ done: true, day, of }); })), btn('記下來', app.run(async () => { l.close(); await put(top() && n >= top() ? { done: true, day, of } : { n, day, of }); }), { kind: 'main' })] });
  return l.done;
}

// ---------- 排進度 ----------
const calName = (x, k) => 'book:' + x.id + ':' + k;
/** 每週聊的那天、讀完那天放進共同日程 */
async function toDays(app, x) {
  const l = steps(x), T = total(x), who = app.room.people.length < 13 ? app.room.people.map((p) => p.id) : null, talk = l.slice(0, -1); let ok = true;
  if (talk.length) ok = (await toCalendar(app, calName(x, 'talk'), { title: '一起聊《' + x.title + '》', body: talk.map((s) => time.date(time.fromKey(s.d)) + '：讀到' + pageText(x, s.n) + (s.t ? '，' + s.t : '')).join('\n').slice(0, 900), day: talk[0].d, time: x.data.at || null, minutes: 90, who, repeat: talk.length > 1 ? 'week' : null, stop: talk[talk.length - 1].d, remind: [60] })) !== false; else ok = (await offCalendar(app, calName(x, 'talk')).catch((e) => e.code === 'LINK_GONE' || e.code === 'LINK_NOT_FOUND')) !== false;
  return (await toCalendar(app, calName(x, 'end'), { title: '《' + x.title + '》讀完的日子', body: T && !pct(x) ? '一共 ' + T + ' 頁' : '', day: x.data.goal, who })) !== false && ok;
}
const offDays = async (app, x) => { let ok = true; for (const k of ['talk', 'end']) ok = (await offCalendar(app, calName(x, k)).catch((e) => e.code === 'LINK_GONE' || e.code === 'LINK_NOT_FOUND')) !== false && ok; return ok; };
export async function planBook(app, x) {
  if (!total(x)) { const id = await editBook(app, x); if (!id || !total(app.store.get(x.id))) { app.toast('先填一共幾頁，才排得出進度'); return null; } x = app.store.get(x.id); }
  const s = app.store, d = x.data, now = today(app), r = rec(x, app.me), plus = (n) => time.dayKey(app.store.now() + n * 864e5), f = { from: d.from || now, goal: d.goal && d.goal >= now ? d.goal : plus(Math.max(6, Math.min(60, Math.ceil(total(x) / (pct(x) ? 4 : 22)) - 1))), meet: Number.isInteger(d.meet) ? d.meet : -1, at: d.at || '21:00' }, had = !!d.goal; let cal = had ? !!d.cal : true;
  const look = () => ({ ...x, data: { ...d, from: f.from, goal: f.goal, meet: f.meet < 0 ? undefined : f.meet, at: f.at || undefined } }), l = app.stage.sheet({ title: '排進度', full: true, body: () => { const y = look(), t = steps(y), each = perDay(y, r.n, now); return [
    pair(dayField('哪天開始', f.from, (v) => { f.from = v || now; l.redraw(); }), dayField('哪天讀完', f.goal, (v) => { f.goal = v || f.goal; l.redraw(); }, { min: f.from })),
    app.room.people.length > 1 && field('每週哪天一起聊', h('div.books-week', { role: 'group', 'aria-label': '每週星期幾一起聊' }, [1, 2, 3, 4, 5, 6, 0].map((k) => h('button', { key: k, 'aria-pressed': f.meet === k, 'aria-label': '星期' + WEEK[k], onclick: () => { f.meet = f.meet === k ? -1 : k; l.redraw(); } }, WEEK[k]))), { hint: f.meet < 0 ? '沒有要約就不用選。' : '' }),
    app.room.people.length > 1 && f.meet >= 0 && field('幾點', input({ type: 'time', value: f.at, label: '幾點', onchange: (v) => { f.at = v; } })),
    t.length ? h('section.books-steps', { key: 'steps', 'aria-live': 'polite' }, h('p', h('b', each ? '一天 ' + each + (pct(x) ? '%' : ' 頁') : '照這樣讀'), r.n ? '，從我現在的' + pageText(x, r.n, '算起。') : '，從第一頁算起。'), h('ol', t.slice(0, 40).map((q) => h('li', { key: q.d, class: q.d < now && 'past' }, h('i', stamp(+q.d.slice(5, 7) + '.' + q.d.slice(8), { size: 14, seed: seedOf(q.d) })), h('span', q.n >= total(x) ? '讀完' : '讀到' + pageText(x, q.n), q.t && h('small', { 'data-no-hans': '' }, q.t)))))) : h('p.books-steps', '讀完的日子要在開始之後。'),
    list(switchRow({ icon: 'calendar', tone: 't3', title: '放進共同日程', on: cal, onchange: (v) => { cal = v; } }))
  ]; }, foot: () => [had && btn('先不排了', app.run(async () => { await s.save(x.id, { data: { goal: null, meet: null, at: null, cal: null } }, { force: true }); l.close(); const ok = !d.cal || await offDays(app, x); app.toast(ok ? '拿掉了' : '拿掉了。日程裡別人排的那幾筆，要請他刪'); }), { class: 'fit' }), btn(had ? '改好了' : '就這樣讀', app.run(async () => {
    const y = look(); if (!steps(y).length) throw new Error('讀完的日子要在開始之後。'); await s.save(x.id, { data: { from: f.from, goal: f.goal, meet: f.meet < 0 ? null : f.meet, at: f.meet < 0 ? null : f.at || null, cal: cal ? 1 : null } }, { force: true }); l.close(true);
    const ok = cal ? await toDays(app, y) : !d.cal || await offDays(app, x), text = '《' + x.title + '》' + time.date(time.fromKey(f.goal)) + '讀完' + (rhythm(y) ? '，' + rhythm(y) : ''); app.toast(ok ? '排好了' : '書單排好了。共同日程那幾筆是別人排的，要請他改', ok ? { action: { label: '發到聊天', run: () => app.share(x, text).catch((e) => app.stage.fail(e)) } } : {});
  }), { kind: 'main' })].filter(Boolean) });
  return l.done;
}

// ---------- 讀完 ----------
/** 打分數、寫一句。剛讀完的時候會先看到自己的圓章 */
export async function finish(app, x) {
  const r = rec(x, app.me), f = { r: r.r, say: r.say, d: r.d || today(app) }, l = app.stage.sheet({ title: r.d ? '我讀完了' : '打分數', focus: false, body: () => [h('div.books-end', { key: 'end', style: { '--mo': inkOf(app, app.me) } }, cover(x, 92), r.d ? seal('讀完', f.d.replaceAll('-', '.'), seedOf(x.id + app.me), 104) : null), h('div.books-rate', { key: 'r' }, rate(f.r, (n) => { f.r = n; l.redraw(); }, { label: '我給幾顆星' })), field('一句話', area({ value: f.say, max: 90, rows: 2, label: '一句話', placeholder: '名字記不住沒關係', oninput: (t) => { f.say = t; } })), r.d ? dayField('哪一天讀完的', f.d, (v) => { f.d = v && v <= today(app) ? v : f.d; l.redraw(); }, { max: today(app) }) : null],
    foot: () => [btn('好了', app.run(async () => { const say = tidy(f.say), v = { ...(f.r ? { r: f.r } : {}), ...(say ? { say } : {}) }; if (f.r !== r.r || say !== r.say) await app.store.mark(x.id, 'score', Object.keys(v).length ? v : null); if (r.d && f.d !== r.d) { const was = app.store.get(x.id).marks.find((m) => m.k === 'page' && m.p === app.me)?.v; if (was) await app.store.mark(x.id, 'page', { ...was, d: f.d }); } l.close(true); }), { kind: 'main' })] });
  return l.done;
}
