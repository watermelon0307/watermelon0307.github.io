// 推坑傳單：影印店的色紙，標題反白，封面印成黑白，下緣剪成一條一條。撕一條就是收下。
import { h, svg, btn, textBtn, iconBtn, icon, avatar, area, input, field, chips, list, switchRow, empty, finder, time } from '../../social/kit.mjs';
import { rate, score } from '../../den/lib/bits.mjs';
import { stars } from '../../den/lib/works.mjs';
import { pickPeople } from '../parts.mjs';
import { marks, myMark } from '../store.mjs';
import { addOnce, commit, draft, pages, people, toss } from './base.mjs';
import { dice, seedOf } from './poster.mjs';
import { asWork, cover, lastMove, rec, saying, setMine, twin, unitName, workId } from './work.mjs';
import { kindName } from '../../den/lib/base.mjs';

const SHEETS = ['#F3E4A0', '#F1C6CC', '#C3DBEA', '#CAE2C1', '#F3CDA3', '#DBD2EB', '#E8E3D6'], ORDER = [3, 1, 5, 0, 6, 2, 4], N = 7;   // lint-ok 內容美術：影印店的色紙
export const WARN = ['慢熱', '會哭', '很虐', '血腥', '恐怖', '有感情線', '開放式結局', '還沒完結', '結局有爭議', '成人向'];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const sheetOf = (p) => SHEETS[(p.data.paper ?? seedOf(p.title) % SHEETS.length) % SHEETS.length], big = (t) => { const n = [...t].reduce((a, c) => a + (/[\u2e80-\uffef]/.test(c) ? 1 : .55), 0); return n <= 4 ? 46 : n <= 6 ? 38 : n <= 9 ? 29 : n <= 16 ? 24 : 20; };
/** 傳單上這部作品的樣子；片單裡那一部還在，就用現在的 */
const work = (app, p) => app.store.get(p.data.work) || { id: p.id, title: p.title, data: p.data, marks: [] };
const facts = (d) => [kindName(d.kind || 'other'), +d.total ? d.total + ' ' + unitName(asWork({ title: '', data: d })) : '', d.y, d.by].filter(Boolean);
const rag = (seed) => { const R = dice(seed); let d = 'M0 0H46V5'; for (let x = 46; x > 0;) { x -= 3 + R() * 5; d += `L${Math.max(0, x).toFixed(1)} ${(2.5 + R() * 7).toFixed(1)}`; } return svg('svg', { viewBox: '0 0 46 11', preserveAspectRatio: 'none', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: d + 'Z' })); };
/** 這張傳單是不是在問我 */
export const forMe = (app, p) => p.author !== app.me && (!p.data.to?.length || p.data.to.includes(app.me));
export const waitingFor = (app, p) => forMe(app, p) && !myMark(p, 'take');

/** 一張傳單。o：{ open 點紙面、take 撕一條、body 自己放正文（編輯時） } */
export function flyer(app, p, o = {}) {
  const x = work(app, p), d = p.data, sd = seedOf(p.id || p.title), got = marks(p, 'take').filter((m) => m.v?.a === 'in').sort((a, b) => a.at - b.at), gaps = new Map(got.slice(0, N).map((m, i) => [ORDER[i], m.p])), R = dice(sd), word = /[\u2e80-\u9fff\uac00-\ud7af]/.test(p.title) ? [...p.title.replace(/[^\p{L}\p{N}]/gu, '')].slice(0, 5) : p.title.slice(0, 11);   // 直的字一個一個疊，不靠字型有沒有直排
  const strips = Array.from({ length: N }, (_, i) => { const t = (R() - .5) * 2.4; return gaps.has(i) ? h('span.gone', { key: i }, rag(sd + i), avatar(app.room.person(gaps.get(i)), 28)) : h('span.s', { key: i, 'data-i': i, style: { '--t': t.toFixed(2) + 'deg' } }, h('i', { class: typeof word === 'string' && 'la', 'data-no-hans': '' }, typeof word === 'string' ? word : word.map((c, k) => h('u', { key: k }, c)))); });
  const top = [h('span.hd', { style: { fontSize: big(p.title || '作品') + 'px' }, 'data-no-hans': '' }, p.title || '作品'),
    h('span.md', h('span.ph', cover(x, 96)), h('span.tx', h('small.fa', { 'data-no-hans': '' }, facts(d).join('　')), o.body || h('span.why', p.body)))];
  return h('article.library-flyer', { key: 'f' + p.id, style: { '--paper': sheetOf(p), '--turn': ((sd % 5) - 2) * .22 + 'deg' }, 'aria-label': '《' + p.title + '》的傳單' },
    h('div.sheet', o.open ? h('button.top', { onclick: o.open }, top) : h('div.top', top),
      (d.warn?.length || d.like) && h('dl', d.warn?.length ? h('div', h('dt', '先說'), h('dd', d.warn.map((w) => h('i', w)))) : null, d.like && h('div', h('dt', '很像'), h('dd', { 'data-no-hans': '' }, d.like))),
      h('p.by', avatar(app.room.person(p.author || app.me), 28), h('span', (p.author || app.me) === app.me ? '我推的' : app.room.nameOf(p.author) + '推的', app.room.direct ? null : '，給' + (d.to?.length ? people(app, d.to) : '大家')), p.made && h('time', time.date(p.made)), o.menu && h('button.mo', { 'aria-label': '這張傳單', title: '這張傳單', onclick: (e) => o.menu(e.currentTarget) }, icon('more')))),
    o.take ? h('button.strips', { 'aria-label': '撕一條，收下', onclick: (e) => o.take(e.currentTarget, ORDER.find((i) => !gaps.has(i))) }, strips) : h('div.strips', { 'aria-hidden': 'true' }, strips));
}

/** 撕下來：那一條先掉下去，再記到伺服器 */
async function tear(app, p, el, i) { const s = el?.querySelector(`[data-i="${i}"]`); if (s && !still()) { s.classList.add('fall'); await new Promise((r) => setTimeout(r, 300)); } await answer(app, p, 'in'); }
/** 回答一張傳單：in 收下（放進想看）、seen 看過了、no 先不要 */
export async function answer(app, p, a) {
  const s = app.store; await s.mark(p.id, 'take', { a }); let x = s.get(p.data.work) || twin(s, { title: p.title, alt: p.data.alt, kind: p.data.kind });
  const undo = (fn) => ({ action: { label: '復原', run: () => Promise.all([s.mark(p.id, 'take', null), fn?.()]).catch((e) => app.stage.fail(e)) } });
  if (a === 'no') { app.toast('回他先不要了', undo()); return; }
  if (!x) { const { work: _, to, warn, like, paper, ...d } = p.data; x = await addOnce(s, 'work', { title: p.title, data: d }, workId(app.room.id, p.title, d.kind)); }
  const r = rec(x, app.me); if (r.s && !(a === 'seen' && r.s === 'want')) { app.toast(a === 'in' ? '收下了' : '跟他說看過了', undo()); return; }
  await setMine(app, x, { s: a === 'in' ? 'want' : 'done' }); app.toast(a === 'in' ? '收下了，放進想看' : '記成看完了', undo(() => setMine(app, x, { s: r.s })));
}
/** 傳單底下那一排：還沒回的給三顆鍵，回過的說結果 */
export function replies(app, p) {
  const mine = myMark(p, 'take'), all = marks(p, 'take'), run = (a) => app.run(() => answer(app, p, a)), by = (a) => all.filter((m) => m.v?.a === a && m.p !== app.me).map((m) => m.p), asked = (p.data.to?.length ? p.data.to : app.room.people.map((q) => q.id)).filter((q) => q !== p.author), quiet = asked.filter((q) => !all.some((m) => m.p === q));
  const line = (ids, text) => (ids.length ? people(app, ids.slice(0, 6)) + (ids.length > 6 ? '等 ' + ids.length + ' 個人' : '') + text : ''), says = all.filter((m) => m.v?.done && (m.v.say || m.v.r || m.p !== app.me)), rest = [line(by('in').filter((q) => !says.some((m) => m.p === q)), '收下了'), line(by('seen'), '看過了'), line(by('no'), '先不要'), p.author === app.me && line(quiet, '還沒回')].filter(Boolean);
  return h('div.library-replies', { key: 'a' + p.id },
    waitingFor(app, p) ? h('div.go', btn('先不要', run('no')), btn('看過了', run('seen')), btn('收下', run('in'), { kind: 'soft', icon: 'scissors' }))
      : mine ? h('p', { in: '你收下了', seen: '你看過了', no: '你先不要' }[mine.a] || '', !mine.done && textBtn('改回答', app.run(() => app.store.mark(p.id, 'take', null)))) : null,
    says.map((m) => h('p.said', { key: m.p }, avatar(app.room.person(m.p), 28), h('span', h('b', m.p === app.me ? '我' : app.room.nameOf(m.p)), '看完了', score(m.v.r), m.v.say && h('q', { 'data-no-hans': '' }, m.v.say)))),
    rest.length ? h('p.rest', rest.join('。') + '。') : null);
}
/** 傳單加回答，整塊 */
export const post = (app, p, o = {}) => h('div.library-post', { key: p.id }, flyer(app, p, { open: o.open, menu: (el) => app.stage.menu(el, flyerMenu(app, p)), take: waitingFor(app, p) ? (el, i) => tear(app, p, el, i).catch((e) => app.stage.fail(e)) : null }), replies(app, p));

/** 收下的那部看完了，跟推的人說一聲：傳單上留一句，聊天裡也發一張 */
export function owed(app, x) { return app.store.list('pitch', { where: (p) => p.author !== app.me && (p.data.work === x.id || twin(app.store, { title: p.title, alt: p.data.alt, kind: p.data.kind })?.id === x.id) && myMark(p, 'take')?.a === 'in' && !myMark(p, 'take').done }); }
export async function tell(app, x, p) {
  const who = app.room.nameOf(p.author), r0 = rec(x, app.me), f = { r: r0.r, say: '' };
  const l = app.stage.sheet({ title: '跟' + who + '說', focus: false, body: () => [h('p.library-told', { 'data-no-hans': '' }, '你推的《' + x.title + '》我看完了'), rate(f.r, (n) => { f.r = n; l.redraw(); }, { label: '幾顆星' }), field('想說的', area({ value: f.say, max: 120, label: '想說的', placeholder: '結尾、角色、哪一幕', oninput: (t) => { f.say = t; } }))],
    foot: () => [btn('說', app.run(async () => {
      await app.store.mark(p.id, 'take', { a: 'in', done: time.dayKey(app.store.now()), ...(f.r ? { r: f.r } : {}), ...(f.say.trim() ? { say: f.say.trim() } : {}) }); if (f.r && f.r !== r0.r) await setMine(app, x, { r: f.r });
      l.close(true); await app.share(p, '你推的《' + x.title + '》我看完了' + (f.r ? '，' + stars(f.r) + ' 顆星' : '')); app.toast('說了');
    }), { kind: 'main', icon: 'send' })] });
  return (await l.done) === true;
}

/** 從片單挑一部；where 篩選，回傳那一部或 null */
export async function chooseWork(app, { title = '哪一部', where = () => true, first } = {}) {
  let q = ''; const more = pages(30); const l = app.stage.sheet({ title, full: true, body: () => { const all = app.store.list('work', { where }).sort((a, b) => (first ? first(b) - first(a) : 0) || lastMove(b) - lastMove(a)), w = q.trim().toLowerCase(), hit = all.filter((x) => !w || (x.title + ' ' + (x.data.alt || '') + ' ' + (x.data.by || '')).toLowerCase().includes(w));
    return [all.length > 8 && finder({ value: q, placeholder: '找作品', oninput: (t) => { q = t; more.reset(); l.redraw(); } }), hit.length ? h('div.library-pick', more.cut(hit).map((x) => h('button', { key: x.id, onclick: () => l.close(x) }, cover(x, 40), h('span', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small.so-clip', saying(x, rec(x, app.me)) || kindName(x.data.kind || 'other'))), icon('chevron-right'))), more.tail(hit, () => l.redraw())) : empty({ icon: 'search', small: true, title: all.length ? '沒有找到' : '這裡還沒有作品' })]; } });
  return (await l.done) || null;
}

/** 寫一張、改一張。直接寫在紙上 */
export async function makeFlyer(app, x, p) {
  const s = app.store; if (!x && !p) { x = await chooseWork(app, { title: '推哪一部', first: (w) => ['done', 'doing'].indexOf(rec(w, app.me).s) + 1 ? 1 : 0 }); if (!x) return null; }
  const saved = !p ? draft('library.pitch.' + x.id) : null, t = p ? p.title : x.title, f = { body: '', warn: [], like: '', to: [], paper: null, ...(p ? { ...p.data, body: p.body, to: p.data.to || [], warn: p.data.warn || [], like: p.data.like || '' } : saved.get() || {}) }; let own = '', chat = !p, done = false;
  const set = (k, v) => { f[k] = v; saved?.set?.({ body: f.body, warn: f.warn, like: f.like, to: f.to, paper: f.paper }); }, base = p ? p.data : { work: x.id, kind: x.data.kind, y: x.data.y, by: x.data.by, alt: x.data.alt, total: x.data.total, unit: x.data.unit, uname: x.data.uname, art: x.data.art, cover: x.data.cover };
  const look = () => ({ id: p?.id || 'draft' + x.id, title: t, body: f.body, author: app.me, marks: [], data: { ...base, paper: f.paper ?? undefined, like: '', warn: [] } }), others = app.room.others;
  const l = app.stage.sheet({ title: p ? '改傳單' : '寫傳單', full: true, onClose: () => { if (!done && p && f.body !== p.body) app.toast('改的還沒存', { action: { label: '接著改', run: () => makeFlyer(app, null, { ...p, body: f.body, data: { ...p.data, warn: f.warn, like: f.like, to: f.to } }) } }); }, body: () => [
    flyer(app, look(), { body: area({ id: 'library-why', key: 'why', value: f.body, max: 600, rows: 4, tall: 420, label: '為什麼要看', placeholder: '為什麼非看不可', oninput: (v) => set('body', v) }) }),
    h('div.library-paper', { key: 'paper', role: 'radiogroup', 'aria-label': '哪一種紙' }, SHEETS.map((c, i) => h('button', { key: i, role: 'radio', 'aria-checked': c === sheetOf(look()), 'aria-label': ['鵝黃', '粉紅', '水藍', '淺綠', '橘', '淡紫', '米白'][i], style: { '--c': c }, onclick: () => { set('paper', i); l.redraw(); } }))),
    field('先說一聲', chips([...new Set([...WARN, ...f.warn])].map((w) => [w, w]), f.warn, (v) => { set('warn', v); l.redraw(); }, { multi: true, max: 6, label: '先說一聲' })),
    h('div.library-own', { key: 'own' }, input({ value: own, max: 12, label: '自己寫一個', placeholder: '自己寫一個', oninput: (v) => { own = v; }, onenter: () => put() }), btn('加上', () => put(), { small: true })),
    field('很像', input({ value: f.like, max: 60, label: '很像哪一部', placeholder: '看過哪一部的人會喜歡', oninput: (v) => set('like', v) })),
    others.length > 1 && field('推給誰', pickPeople(app.room, f.to, (v) => { set('to', v); l.redraw(); }, { people: others }), { hint: f.to.length ? '' : '沒有選就是推給大家。' }), !p && list(switchRow({ icon: 'send', title: '發一張到聊天', on: chat, onchange: (v) => { chat = v; } }))
  ], foot: () => [btn(p ? '儲存' : '貼出去', app.run(async () => {
    const body = f.body.trim(); if (!body) { l.body.querySelector('#library-why')?.focus(); throw new Error('先寫一句為什麼要看。'); }
    const data = { ...base, warn: f.warn.length ? f.warn : null, like: f.like.trim() || null, to: f.to.length && f.to.length < others.length ? f.to : null, paper: f.paper };
    if (p) { await commit(app, s.get(p.id) ? { ...p, body: p.body } : p, { body, data }); done = true; l.close(p.id); return; }
    const got = await s.add('pitch', { title: t, body, data }); done = true; saved.clear(); l.close(got.id);
    if (chat) await app.share(got, (app.room.direct ? '推你' : '推坑：') + '《' + t + '》'); app.toast(chat ? '貼出去了，聊天裡也有一張' : '貼出去了');
  }), { kind: 'main' })] });
  const put = () => { const w = own.trim(); if (!w) return; own = ''; if (!f.warn.includes(w)) set('warn', [...f.warn, w].slice(-6)); l.redraw(); };
  return (await l.done) || null;
}

/** 一張傳單的選單：寫的人可以改、可以撕掉 */
export const flyerMenu = (app, p) => [{ icon: 'send', label: '發到聊天', run: () => app.share(p, '《' + p.title + '》').catch((e) => app.stage.fail(e)) }, p.author === app.me && { icon: 'pencil', label: '改傳單', run: () => makeFlyer(app, null, p) }, (p.author === app.me || app.room.lead) && { icon: 'trash', label: '撕掉整張', bad: true, run: () => toss(app, p.id, '撕掉了').catch((e) => app.stage.fail(e)) }].filter(Boolean);
/** 佈告欄：所有的傳單 */
export function openFlyers(app, { focus, open } = {}) {
  let f = 'all'; const more = pages(8);
  return app.page((v) => {
    v.title('傳單'); v.right(iconBtn('plus', '寫傳單', () => makeFlyer(app)));
    v.draw(() => {
      const all = app.store.list('pitch').sort((a, b) => b.made - a.made), has = { all: () => true, ask: (p) => waitingFor(app, p), in: (p) => myMark(p, 'take')?.a === 'in', me: (p) => p.author === app.me }, n = (k) => all.filter(has[k]).length, opts = [['all', '全部'], ['ask', '等我回'], ['in', '我收下的'], ['me', '我推的']].filter(([k]) => k === 'all' || k === f || n(k));
      if (!all.length) return empty({ icon: 'megaphone', title: '還沒有人推坑', text: '寫一張傳單，說說為什麼非看不可。', action: { label: '寫傳單', onclick: () => makeFlyer(app) } });
      const l = all.filter(has[f]); if (focus) { const i = l.findIndex((p) => p.id === focus); if (i > 0) l.unshift(...l.splice(i, 1)); }
      return h('div.library-board', opts.length > 1 && chips(opts.map(([k, t]) => [k, t + ' ' + n(k)]), f, (k) => { f = k; more.reset(); v.redraw(); }, { line: true, label: '哪些傳單' }), h('div.in', more.cut(l).map((p) => h('div.it', { key: p.id }, post(app, p, { open: () => { const x = app.store.get(p.data.work) || twin(app.store, { title: p.title, kind: p.data.kind }); if (x) open(x); } })))), l.length ? more.tail(l, v.redraw) : empty({ small: true, icon: 'check', title: '都回過了' }));
    });
  });
}

