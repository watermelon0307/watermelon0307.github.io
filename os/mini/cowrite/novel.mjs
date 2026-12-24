// 接力小說：一本直排的文庫本，翻到最後是一張稿紙，寫著輪到誰。
import { h, iconBtn, btn, segmented, switchRow, list } from '../../social/kit.mjs';
import { pid, prefs, uuid } from '../../social/net.mjs';
import { marks, myMark } from '../store.mjs';
import { Pager, typeset } from './flow.mjs';
import { write } from './pen.mjs';
import { partSheet } from './margin.mjs';
import { partsOf, turnOf, orderOf, spot, forkOf, paths, pens, shut, textOf, leaves, sizeOf, tally, words, crew, lastSeen, saw } from './book.mjs';
import { count, tail, head, han, num, paras, BREAK } from './words.mjs';
import { setup, coverPage } from './desk.mjs';
import { art, coverOf, inkVars } from './cover.mjs';
import { votes, open2, untaken } from './fork.mjs';
import { outBook, colophon, excerpt } from './out.mjs';

const SIZE = [16, 18, 20.5, 24], PAPER = { auto: '跟著主題', cream: '米', white: '白', night: '夜' };
export const lookOf = () => ({ dir: 'v', size: 1, paper: 'auto', by: true, ...prefs.peek('cowrite.read', {}) });
/** 每個人一個顏色：頁邊的小記號用 */
export const hue = (app, w, p) => 'who' + (Math.max(0, crew(app, w).indexOf(p)) % 6);
const mark = (app, w, p, on) => (on ? h('span.by', { class: hue(app, w, p.author), 'data-no-hans': '' }, short(app.room.nameOf(p.author))) : null), short = (n) => { const c = [...n]; return c.length > 3 ? c.slice(0, 3).join('') : n; };
const noteCount = (app) => { const m = new Map(); for (const x of app.store.list('note')) m.set(x.parent, (m.get(x.parent) || 0) + 1); return m; };
const noted = (n) => (n ? h('span.nt', { 'aria-label': n + ' 則註記' }, String(n)) : null);

/** 分章：有章名的那一段開始新的一章；都沒有的話，三十段一章只為了好算 */
export function chapters(app, w, parts, { v = true, by = true, drop = true, tailPage, leadPage } = {}) {
  const out = [], named = parts.some((p) => p.title), map = leaves(app, w), notes = noteCount(app); let k = 0;
  parts.forEach((p, i) => { if (!out.length || (named ? p.title : i % 30 === 0)) out.push({ key: p.id, title: p.title, no: p.title ? ++k : 0, list: [] }); out.at(-1).list.push(p); }); if (!out.length) out.push({ key: 'none', list: [] });
  return out.map((c, i) => ({ key: c.key, name: c.title || w.title || '', parts: c.list.map((p) => p.id), no: c.no, count: c.list.length, lead: !i && leadPage ? leadPage : null, tail: i === out.length - 1 && tailPage ? tailPage : null, build: () => [c.title ? h('div.cowrite-ch', { key: 'ch' }, h('small', '第' + han(c.no) + '章'), h('h2', { 'data-no-hans': '' }, c.title)) : null, ...c.list.map((p, j) => { const t = textOf(app, p, map); return t == null ? folded(app, w, p) : typeset(t, { id: p.id, v, drop: drop && !j, by: mark(app, w, p, by), end: noted(notes.get(p.id)) }); })].flat() }));
}
/** 蓋著的一段：只露出最後一句 */
const folded = (app, w, p) => h('div.cowrite-fold', { key: p.id, 'data-p': p.id, class: hue(app, w, p.author) }, h('i'), h('div', h('b', { 'data-no-hans': '' }, app.room.nameOf(p.author)), h('small', num(sizeOf(app, p)) + ' 字，寫完才打開'), h('q', { 'data-no-hans': '' }, p.data.last || '……')));
export const titlePage = (app, w, sub) => h('div.cowrite-title', h('h2', { 'data-no-hans': '' }, w.title || '還沒有書名'), h('p', { 'data-no-hans': '' }, crew(app, w).map((p) => app.room.nameOf(p)).join('　')), w.body ? h('p.say', { 'data-no-hans': '' }, w.body) : null, sub ? h('small', sub) : null, h('i.ex', { style: inkVars(coverOf(w).ink) }, art({ ...coverOf(w), art: coverOf(w).art === 'plain' ? 'moon' : coverOf(w).art })));
/** 稿紙：字一格一格寫在上面 */
export const grid = (lines, { cols = 9, onclick, label } = {}) => h(onclick ? 'button.cowrite-grid' : 'div.cowrite-grid', { style: { '--cols': cols }, onclick, 'aria-label': label || lines.map((x) => x.t || x).join('，') }, h('span.g', { 'aria-hidden': 'true' }, lines.map((x, i) => h('p', { key: i, class: x.big && 'big', style: x.at ? { '--at': x.at } : null, 'data-no-hans': '' }, x.t || x))));

export function readSheet(app, look, set) {
  const l = app.stage.sheet({ title: '字的樣子', body: () => { const o = look(); return [h('div.cowrite-set', h('b', '大小'), segmented(SIZE.map((_, i) => [i, ['小', '中', '大', '特大'][i]]), o.size, (size) => { set({ size }); l.redraw(); }, { label: '大小' })), h('div.cowrite-set', h('b', '方向'), segmented([['v', '直排'], ['h', '橫排']], o.dir, (dir) => { set({ dir }); l.redraw(); }, { label: '方向' })), h('div.cowrite-set', h('b', '紙'), segmented(Object.entries(PAPER), o.paper, (paper) => { set({ paper }); l.redraw(); }, { label: '紙' })), list(switchRow({ title: '標出是誰寫的', on: o.by, onchange: (by) => set({ by }) }))]; } }); return l;
}
/** 目錄：章名、點點、頁碼；沒分章的就列每一段 */
export function contents(app, w, P, ch, jump) {
  const parts = partsOf(app, w), named = ch.some((c) => c.no), page = (i) => { let k = 0; for (let j = 0; j < i; j++) { if (P.n[j] == null) return ''; k += P.n[j]; } return String(k + 1 + (ch[i].lead ? 1 : 0)); };
  const l = app.stage.sheet({ title: '目錄', body: () => [h('div.cowrite-toc', named ? ch.map((c, i) => h('button', { key: c.key, onclick: () => { l.close(); jump({ part: c.parts[0] }); } }, h('b', { 'data-no-hans': '' }, (c.no ? '第' + han(c.no) + '章　' : '') + c.name), h('i'), h('span', page(i)))) : parts.map((p, i) => h('button.p', { key: p.id, onclick: () => { l.close(); jump({ part: p.id }); } }, h('small', { 'data-no-hans': '' }, han(i + 1)), h('b', { 'data-no-hans': '' }, head(textOf(app, p) || p.data.last || '', 16)), h('i'), h('span', { 'data-no-hans': '' }, app.room.nameOf(p.author))))), h('p.cowrite-fine', tally(app, w).map(([p, n]) => app.room.nameOf(p) + ' ' + num(n) + ' 字').join('，'))] }); return l;
}

export function novel(app, id, { part, gone } = {}) {
  const { store: s, stage } = app;
  return app.push((v) => {
    const w0 = s.get(id), get = () => s.get(id) || w0; let look = lookOf(), sig = '', ch = [], known = new Set(partsOf(app, w0).map((p) => p.id)), seen = lastSeen(id); v.el.classList.add('cowrite-read', 'novel');
    const P = new Pager({ tap: (pid_, i) => tapped(pid_, i), move: () => { const c = P.state.ch; v.title(get().title || '還沒有書名', { sub: c?.no ? '第' + han(c.no) + '章　' + c.name : null }); } });
    const tapped = (p, i) => { const x = s.get(p); if (!x) return; const t = textOf(app, x); partSheet(app, x, { i: t == null ? null : i, label: '第' + han(partsOf(app, get()).findIndex((y) => y.id === p) + 1) + '段', edit: get().state === 'done' ? null : () => edit(x), extra: (y, l, act) => [y.data.fork && act('git-branch', '另一條路', () => { l.close(); untaken(app, y); }), t != null && act('quote', '書摘', () => { l.close(); excerpt(app, get(), y, i); })] }); };
    // ---------- 寫 ----------
    const before = () => { const ps = partsOf(app, get()), p = ps.at(-1); if (!p) return h('p.hint', '這是第一段。從哪裡開始都可以。'); const t = textOf(app, p); if (t == null || (shut(get()) && p.author !== pid())) return [h('small', { 'data-no-hans': '' }, app.room.nameOf(p.author) + '停在這一句'), h('p', { 'data-no-hans': '' }, p.data.last)]; const l = paras(t).filter((x) => x !== BREAK); return l.slice(-2).map((x, i) => h('p', { key: i, 'data-no-hans': '' }, [...x].length > 110 ? '…' + [...x].slice(-110).join('') : x)); };
    const sealed = (body) => ({ body: '', data: { blind: true, n: count(body), last: tail(body, 40) } });
    /** 編號在打開稿紙的時候就定好：送到一半斷線、再按一次也只會有一段 */
    const store = async (body, title, nid, lid) => { const w = get(), pos = s.after(s.list('part', { parent: id })), put = (kind, patch, x) => (s.get(x) ? s.save(x, patch) : s.add(kind, patch, x)); if (w.data.blind) { await put('leaf', { parent: id, slot: nid, body }, lid); await put('part', { parent: id, title, pos, ...sealed(body) }, nid); } else await put('part', { parent: id, title, body, pos }, nid); known.add(nid); };
    const next = () => { const w = get(), ps = partsOf(app, w), key = spot(ps), d = w.data, nid = uuid(), lid = uuid(); write(app, { key: id.slice(0, 8) + '.' + key.slice(0, 8), w, look: 'novel', title: '第' + han(ps.length + 1) + '段', lead: before, min: d.min, max: d.max, name: { value: '', hint: '從這裡換新的一章的話，寫章名' }, ok: '接上去', check: () => (spot(partsOf(app, get())) !== key && !s.get(nid) ? '剛剛有人先接了一段，看過再送' : null), save: async (body, title) => { await store(body, title, nid, lid); draw(); P.load(ch, { part: nid }); } }); };
    const edit = (p) => write(app, { key: 'e.' + p.id.slice(0, 12), w: get(), look: 'novel', title: '改這一段', value: textOf(app, p) || '', name: { value: p.title, hint: '章名，不換章就空著' }, min: 0, max: get().data.max, ok: '存起來', save: async (body, title) => { if (p.data.blind) { const lf = s.list('leaf', { parent: id, where: (x) => x.slot === p.id })[0]; if (lf) await s.save(lf.id, { body }); await s.save(p.id, { title, data: sealed(body).data }); } else await s.save(p.id, { title, body }); } });
    const path = (f) => { const old = paths(app, f).find((p) => p.author === pid()); write(app, { key: 'f.' + f.id.slice(0, 12), w: get(), look: 'novel', title: '我的版本', sub: '大家各寫一個，再選', lead: before, value: old?.body || '', min: get().data.min, max: get().data.max, ok: old ? '存起來' : '放上去', check: () => (s.get(f.id)?.state ? '已經選好了，這一段用不到了' : null), save: async (body) => { if (old) await s.save(old.id, { body }); else await s.add('part', { parent: id, body, pos: s.after(s.list('part', { parent: id })), data: { fork: f.id } }); } }); };
    const vote = () => { const f = forkOf(app, get()); if (f) votes(app, id, f.id, { path: () => path(f), before }); };

    // ---------- 最後一頁 ----------
    const end = () => {
      const w = get(), ps = partsOf(app, w), t = turnOf(app, w, ps), me = t === pid(), f = forkOf(app, w), no = '第' + han(ps.length + 1) + '段', d = w.data; if (w.state === 'done') return colophon(app, w);
      if (f) { const l = paths(app, f); return grid([{ t: l.length ? '有' + han(l.length) + '個版本' : '各寫一個版本', big: true, at: 2 }, { t: no + '怎麼走', at: 2 }, ...(l.length ? l.slice(0, 3).map((p) => ({ t: app.room.nameOf(p.author), at: 4 })) : [{ t: '還沒有人寫', at: 4 }])], { onclick: vote }); }
      const busy = pens(app, w).includes(t); return grid([{ t: me ? '輪到你' : (busy ? '' : '等') + app.room.nameOf(t), big: true, at: 2 }, ...(busy && !me ? [{ t: '正在寫', big: true, at: 4 }] : []), { t: no, at: 2 }, ...(d.max ? [{ t: han(d.min || 1) + '到' + han(d.max) + '字', at: 2 }] : [])], { onclick: me ? next : null });
    };
    const lead = () => titlePage(app, get(), get().data.blind ? '蓋著寫的小說' : null);
    const paint = () => { const w = get(); ch = chapters(app, w, partsOf(app, w), { v: look.dir === 'v', by: look.by, tailPage: end, leadPage: partsOf(app, w).length ? lead : null }); };
    const draw = (where) => { const w = get(), ps = partsOf(app, w), map = leaves(app, w), n = noteCount(app), now = JSON.stringify([w.ver, look, ps.map((p) => p.id + p.ver + (textOf(app, p, map) == null ? 'x' : '') + (n.get(p.id) || 0))]); paint(); if (now !== sig || where) { sig = now; P.load(ch, where); } else P.touch(ch); foot(); };
    const foot = () => {
      const w = get(), ps = partsOf(app, w), t = turnOf(app, w, ps), f = forkOf(app, w), voted = f && paths(app, f).some((p) => myMark(p, 'pick')), toc = iconBtn('list', '目錄', () => contents(app, get(), P, ch, (x) => P.jump(x))), aa = iconBtn('type', '字的樣子', () => readSheet(app, () => look, set));
      const main = w.state === 'done' ? h('span.st', num(words(app, w)) + ' 字') : f ? btn(voted ? '看大家選哪個' : '選下一段怎麼走', vote, { kind: voted ? 'ghost' : 'main' }) : t === pid() ? btn('接著寫', next, { kind: 'main' }) : h('span.st', { 'data-no-hans': '' }, pens(app, w).includes(t) ? app.room.nameOf(t) + '正在寫' : '等' + app.room.nameOf(t) + '接');
      v.foot(h('div.cowrite-foot', toc, main, aa)); v.el.dataset.paper = look.paper;
    };
    const set = (o) => { look = { ...look, ...o }; prefs.set('cowrite.read', look, 1500); P.look({ dir: look.dir, size: SIZE[look.size] }); draw(); };
    P.look({ dir: look.dir, size: SIZE[look.size] }); v.draw(() => P.el);
    v.right(iconBtn('more', '更多', (e) => { const w = get(), ps = partsOf(app, w), t = turnOf(app, w, ps), own = w.author === pid() || app.lead, me = t === pid(), k = spot(ps), going = w.state !== 'done' && !forkOf(app, w), ord = orderOf(app, w), passed = marks(w, 'pass').some((m) => m.p === pid() && m.v === k);
      stage.menu(e.currentTarget, [going && !w.data.blind && (me || own) && ps.length > 0 && ord.length > 1 && { icon: 'git-branch', label: '各寫一個版本再選', sub: '下一段大家投票決定', run: () => open2(app, id).then(vote, (x) => stage.fail(x)) }, going && me && ord.length > 1 && { icon: 'skip-forward', label: '這一輪先跳過我', run: () => s.mark(id, 'pass', k).catch((x) => stage.fail(x)) }, going && passed && !me && { icon: 'undo', label: '這一輪還是我寫', run: () => s.mark(id, 'pass', null).catch((x) => stage.fail(x)) }, going && !me && own && ord.length > 1 && { icon: 'skip-forward', label: '先跳過' + app.room.nameOf(t), run: () => s.save(id, { data: { skip: { k, p: [...(w.data.skip?.k === k ? w.data.skip.p : []), t] } } }).catch((x) => stage.fail(x)) }, { icon: 'send', label: '發到聊天', run: () => app.share(w, w.title || '接力小說').catch((x) => stage.fail(x)) }, { icon: 'share', label: '匯出和發表', run: () => outBook(app, id) }, own && { icon: 'image', label: '封面', run: () => coverPage(app, id) }, { icon: 'settings', label: '設定', run: () => setup(app, id, { gone: () => { v.gone = true; v.close(); } }) }].filter(Boolean)); }));
    v.on(s.on(() => { if (!v.alive || v.gone) return; const w = s.get(id); if (!w) { if (s.loaded === true) { app.toast('這一本已經被刪掉了'); v.close(); gone?.(); } return; } const add = partsOf(app, w).find((p) => !known.has(p.id)); for (const p of partsOf(app, w)) known.add(p.id); draw(); if (add && add.author !== pid() && stage.top === v) app.toast(app.room.nameOf(add.author) + '接了一段', { action: { label: '看', run: () => P.jump({ part: add.id }) } }); saw(id, s.now()); }));
    v.on(() => { P.close(); saw(id, s.now()); }); foot();
    queueMicrotask(() => { const ps = partsOf(app, get()), fresh = part || ps.find((p) => p.author !== pid() && p.made > seen && seen)?.id; draw(fresh ? { part: fresh } : seen || !ps.length ? { end: true } : { c: 0, p: 0 }); saw(id, s.now()); P.el.focus({ preventScroll: true }); });
  });
}
