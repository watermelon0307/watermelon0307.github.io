// 桌面：每一本照它裝訂的樣子攤在桌上，最上面那本是現在最該翻開的。還有開一本新的、設定、做封面。
import { h, paint, icon, iconBtn, btn, input, segmented, switchRow, list, row, section, time } from '../../social/kit.mjs';
import { pid, prefs } from '../../social/net.mjs';
import { pickPhotos, putBlob } from '../../social/media.mjs';
import { crop } from '../../social/crop.mjs';
import { pickPeople } from '../parts.mjs';
import { TYPES, typeOf, status, touched, lastSeen, words, partsOf, orderOf, owners } from './book.mjs';
import { object, coverOf, INKS, ARTS, art, inkVars } from './cover.mjs';
import { num } from './words.mjs';

const wide = () => document.documentElement.classList.contains('wos-wide');
export const KINDS = [['who', '人物'], ['land', '地點'], ['band', '組織'], ['thing', '物件'], ['law', '規矩'], ['past', '事件']].map(([id, n]) => ({ id, n }));
const LONG = { short: ['短', 30, 200], mid: ['中', 100, 600], free: ['不限', 0, 0] };
export const lengthOf = (d) => (!d.max ? 'free' : d.max <= 200 ? 'short' : 'mid');

export function home(app, { open }) {
  const s = app.store; let shown = 24;
  return app.page((v) => {
    v.title('共同創作', { sub: app.room.title }); v.el.classList.add('cowrite-home'); const add = () => fresh(app, { made: open });
    v.right(iconBtn('plus', '開一本新的', add), app.more([]));
    v.draw(() => {
      const t = touched(app), all = s.list('work').map((w) => ({ w, t: t.get(w.id), get s() { return (this.st ||= status(app, w)); } })).sort((a, b) => b.t.at - a.t.at); if (!all.length) return none(add);
      const open_ = all.filter((x) => x.w.state !== 'done'), going = [...open_.slice(0, 60).sort((a, b) => b.s.me - a.s.me || b.t.at - a.t.at), ...open_.slice(60)], over = all.filter((x) => x.w.state === 'done'), first = going[0], rest = going.slice(1), big = wide();
      const news = (x) => x.t.by !== pid() && x.t.at > (lastSeen(x.w.id) || x.w.made) && !x.s.me, lay = (x, w) => h('button.cowrite-lay', { key: x.w.id, onclick: () => open(x.w.id), 'aria-label': (x.w.title || TYPES[typeOf(x.w)].name) + '，' + x.s.say }, object(app, x.w, { w, tag: typeOf(x.w) === 'novel' ? x.s.say : null }), h('span.say', { class: x.s.me && 'me' }, news(x) && h('i.dot', { 'aria-label': '有新的' }), x.s.say), h('small', words(app, x.w) ? num(words(app, x.w)) + ' 字' : time.ago(x.t.at)));
      return [first ? h('button.cowrite-now', { key: 'now', onclick: () => open(first.w.id), 'aria-label': (first.w.title || TYPES[typeOf(first.w)].name) + '，' + first.s.say }, object(app, first.w, { w: big ? 210 : 164, tag: typeOf(first.w) === 'novel' ? TYPES.novel.name : null }), h('span.x', first.s.line ? h('q', { 'data-no-hans': '' }, first.s.line) : h('q.hint', TYPES[typeOf(first.w)].say), h('span.say', { class: first.s.me && 'me' }, first.s.say, h('small', words(app, first.w) ? num(words(app, first.w)) + ' 字' : time.ago(first.t.at))))) : null,
        h('div.cowrite-table', { key: 'table' }, rest.slice(0, shown).map((x) => lay(x, big ? 150 : 124)), h('button.cowrite-lay.new', { key: 'new', onclick: add }, h('span.blank', { style: { '--w': (big ? 150 : 124) + 'px' } }, icon('plus')), h('span.say', '開一本新的'))),
        rest.length > shown ? h('div.cowrite-more', { key: 'more' }, btn('再看 ' + Math.min(24, rest.length - shown) + ' 本', () => { shown += 24; v.redraw(); }, { kind: 'ghost' })) : null,
        over.length ? section('寫完的', { key: 'over' }, h('div.cowrite-table', over.slice(0, shown).map((x) => lay(x, big ? 150 : 124)))) : null];
    });
  });
}
const none = (add) => { const demo = (type, title) => ({ id: '', title, data: { type } }), app = { room: { nameOf: () => '' }, store: { list: () => [] } }; return h('div.cowrite-none', { key: 'none' }, h('div.pic', { 'aria-hidden': 'true' }, [['oc', '阿澈'], ['world', '霧港'], ['novel', '雨停之後'], ['free', '夏天'], ['script', '第三月台']].map(([t, n]) => h('span', { class: t }, object(app, demo(t, n), { w: 112, people: [], tag: '輪流寫的小說' })))), h('h2', '一起寫一本'), h('p', '小說、小誌、設定集、角色，還有劇本。'), btn('開一本新的', add, { kind: 'main' })); };

/** 開一本新的：滑一下換一種，書名打上去封面就跟著變 */
export function fresh(app, { made }) {
  const s = app.store, me = pid(), all = app.room.people.map((p) => p.id), f = { type: 'novel', title: '', who: [...all].sort((a, b) => (a === me ? -1 : b === me ? 1 : 0)).slice(0, app.room.direct ? 2 : 6), first: me, long: 'mid', blind: false, ...prefs.peek('cowrite.new', {}) }; f.title = '';
  return app.push((v) => {
    v.title('開一本新的'); v.el.classList.add('cowrite-new'); const keys = Object.keys(TYPES), seed = Math.floor(Math.random() * 900) + 20; let lock = false, held = false;
    const typed = input({ value: '', max: 40, placeholder: '書名，想到再取也可以', label: '書名', oninput: (t) => { f.title = t; v.redraw(); } });
    const pick = (k, move) => { if (f.type === k) return; f.type = k; prefs.set('cowrite.new', { type: k, long: f.long, blind: f.blind }, 1500); v.redraw(); if (move) slide(k); };
    const slide = (k, instant) => { const n = lane.children[keys.indexOf(k)]; if (!n) return; lock = true; lane.scrollTo({ left: n.offsetLeft - (lane.clientWidth - n.offsetWidth) / 2, behavior: instant || matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); clearTimeout(slide.t); slide.t = setTimeout(() => { lock = false; }, instant ? 60 : 420); };
    const lane = h('div.cowrite-lane', { keep: true, onpointerdown: () => { held = true; }, onpointerup: () => { held = false; }, onpointercancel: () => { setTimeout(() => { held = false; }, 500); }, onscroll: () => { if (lock) return; clearTimeout(lane.t); lane.t = setTimeout(() => { const mid = lane.scrollLeft + lane.clientWidth / 2, i = [...lane.children].reduce((b, n, j) => (Math.abs(n.offsetLeft + n.offsetWidth / 2 - mid) < Math.abs(lane.children[b].offsetLeft + lane.children[b].offsetWidth / 2 - mid) ? j : b), 0); pick(keys[i]); }, 90); } });
    const cards = () => keys.map((k) => { const w = { id: '', title: f.title.trim(), author: me, data: { type: k, cats: KINDS, order: f.who, cover: { n: seed } } }; return h('button.cowrite-kind', { key: k, 'aria-label': TYPES[k].name, 'aria-pressed': f.type === k, onclick: () => pick(k, true) }, object(app, w, { w: 168, title: f.title.trim() || TYPES[k].name, people: f.who.map((p) => app.room.nameOf(p)) })); });
    const start = app.run(async () => {
      const t = f.type, d = { type: t }, who = all.filter((p) => f.who.includes(p)), order = f.first && who.includes(f.first) ? [f.first, ...who.filter((p) => p !== f.first)] : who;
      if (t === 'novel') { const [, min, max] = LONG[f.long]; Object.assign(d, { order, ...(max ? { min, max } : {}), ...(f.blind ? { blind: true } : {}) }); } else if (t === 'world') d.cats = KINDS; else if (t === 'oc') d.own = who; else d.order = who;
      const p = s.add('work', { title: f.title.trim(), data: { ...d, cover: { n: seed } }, pos: s.after(s.list('work')) }); await p; v.close(); made(p.id);
    });
    v.draw(() => {
      const t = f.type, many = !app.room.direct && app.room.others.length > 0; repaintLane();
      return [h('div', { key: 'lane' }, lane), h('div.cowrite-pick', { key: 'pick', role: 'radiogroup', 'aria-label': '哪一種' }, keys.map((k) => h('button', { key: k, role: 'radio', 'aria-checked': k === t, onclick: () => pick(k, true) }, TYPES[k].name.replace(/^(接力|自由|共同 )/, '')))), h('p.cowrite-hint', { key: 'say', role: 'status' }, TYPES[t].say + '。'), h('div.cowrite-set', { key: 'title' }, typed),
        many && t !== 'world' ? h('div.cowrite-set', { key: 'who' }, h('b', t === 'oc' ? '改動要誰同意' : '誰來寫'), pickPeople(app.room, f.who, (w) => { f.who = w.length ? w : [me]; if (!f.who.includes(f.first)) f.first = f.who[0]; v.redraw(); })) : null,
        t === 'novel' ? h('div.cowrite-set', { key: 'first' }, h('b', '誰先寫'), many ? h('div.cowrite-first', f.who.map((p) => h('button', { key: p, 'aria-pressed': f.first === p, onclick: () => { f.first = p; v.redraw(); } }, p === me ? '我' : app.room.nameOf(p)))) : segmented(all.slice(0, 2).sort((a) => (a === me ? -1 : 1)).map((p) => [p, p === me ? '我' : app.room.nameOf(p)]), f.first, (p) => { f.first = p; v.redraw(); }, { label: '誰先寫' })) : null,
        t === 'novel' ? h('div.cowrite-set', { key: 'long' }, h('b', '一段多長'), segmented(Object.entries(LONG).map(([k, x]) => [k, x[0]]), f.long, (k) => { f.long = k; v.redraw(); }, { label: '一段多長' }), h('small', LONG[f.long][2] ? LONG[f.long][1] + ' 到 ' + LONG[f.long][2] + ' 字' : '想寫多長都可以')) : null,
        t === 'novel' ? h('div.cowrite-set', { key: 'blind' }, list(switchRow({ title: '蓋著寫', sub: '只看得到上一段的最後一句，寫完才打開', on: f.blind, onchange: (on) => { f.blind = on; } }))) : null];
    });
    const repaintLane = () => queueMicrotask(() => { paint(lane, cards()); if (!lock && !held) slide(f.type, true); });   // 重畫會打斷正在滑的動畫，畫完再對齊一次
    v.foot(btn('開始寫', start, { kind: 'main', block: true })); v.onShow?.(() => requestAnimationFrame(() => slide(f.type, true))); setTimeout(() => slide(f.type, true), 60);
  });
}

/** 做封面 */
export function coverPage(app, id) {
  const s = app.store, w0 = s.get(id);
  return app.push((v) => {
    v.title('封面'); v.el.classList.add('cowrite-cover'); let c = { ...coverOf(w0) }, title = w0.title; const hasArt = ['novel', 'free', 'world'].includes(typeOf(w0)), dirty = () => JSON.stringify(c) !== JSON.stringify(coverOf(s.get(id) || w0)) || title !== (s.get(id) || w0).title; v.guard(async () => !dirty() || app.stage.confirm({ title: '封面還沒存', text: '現在離開，剛剛換的不會留下來。', ok: '不存' }));
    const set = (p) => { Object.assign(c, p); v.redraw(); }, now = () => ({ ...(s.get(id) || w0), title: title.trim(), data: { ...(s.get(id) || w0).data, cover: c } });
    const photo = app.run(async () => { const [p] = await pickPhotos({ side: 1600 }); if (!p) return; const t = typeOf(w0), cut = await crop(app.stage, p.data, { title: '裁成封面', ratio: t === 'free' ? .735 : 1, side: 1100 }); if (!cut) return; set({ b: await putBlob(app.room.id, cut.data || cut, '封面') }); });
    const typed = input({ value: title, max: 40, placeholder: '書名', label: '書名', oninput: (t) => { title = t; v.redraw(); } });
    v.draw(() => [h('div.cowrite-stand', { key: 'st' }, object(app, now(), { w: Math.min(210, (v.el.offsetHeight || 800) * .27), tag: typeOf(w0) === 'novel' ? TYPES.novel.name : null })), h('div.cowrite-set', { key: 'ti' }, typed),
      h('div.cowrite-inks', { key: 'ink', role: 'radiogroup', 'aria-label': '顏色' }, Object.entries(INKS).map(([k, o]) => h('button', { key: k, role: 'radio', 'aria-checked': c.ink === k, 'aria-label': o[0], onclick: () => set({ ink: k }) }, h('i', { style: { background: o[1] } }), h('i', { style: { background: o[2] } }), h('i', { style: { background: o[4] } })))),
      hasArt ? h('div.cowrite-arts', { key: 'art', role: 'radiogroup', 'aria-label': '圖', style: inkVars(c.ink) }, Object.entries(ARTS).map(([k, x]) => h('button', { key: k, role: 'radio', 'aria-checked': !c.b && c.art === k, onclick: () => set({ art: k, b: null }) }, h('span.pv', art({ ...c, b: null, art: k })), h('small', x[0]))), h('button', { key: 'photo', role: 'radio', 'aria-checked': !!c.b, onclick: photo }, h('span.pv.add', c.b ? art(c) : icon('image-plus')), h('small', '照片'))) : null,
      hasArt && !c.b && c.art !== 'plain' ? h('div.cowrite-again', { key: 'again' }, btn('換一種排法', () => set({ n: Math.floor(Math.random() * 990) + 1 }), { icon: 'refresh', small: true })) : null]);
    v.foot(btn('用這個封面', app.run(async () => { const cover = { art: c.art, ink: c.ink, n: c.n, ...(c.b ? { b: c.b } : {}) }; await s.save(id, { title: title.trim(), data: { cover } }, { force: true }); v.close(true); }), { kind: 'main', block: true }));
  });
}

/** 這一本的設定 */
export function setup(app, id, { more = [], gone } = {}) {
  const { store: s, stage } = app;
  return app.page((v) => {
    v.title('設定'); v.el.classList.add('cowrite-setup');
    v.draw(() => {
      const w = s.get(id); if (!w) return null; const t = typeOf(w), d = w.data, own = w.author === pid() || app.lead, set = (data, o) => s.save(id, { data }, o).catch((e) => stage.fail(e)), many = !app.room.direct;
      return [h('div.cowrite-stand', { key: 'st' }, object(app, w, { w: 118, tag: t === 'novel' ? TYPES.novel.name : null })),
        own ? h('div', { key: 'a' }, list(row({ icon: 'image', title: '封面和書名', onclick: () => coverPage(app, id) }), row({ icon: 'text-quote', title: '簡介', sub: w.body || '寫一兩句，讓人知道這是什麼', onclick: async () => { const x = await stage.ask({ title: '簡介', value: w.body, max: 300, multi: true, allowEmpty: true }); if (x != null) s.save(id, { body: x }).catch((e) => stage.fail(e)); } }))) : null,
        own && t === 'novel' ? section('規則', { key: 'rule' }, h('div.cowrite-set', h('b', '一段多長'), segmented(Object.entries(LONG).map(([k, x]) => [k, x[0]]), lengthOf(d), (k) => set({ min: LONG[k][1] || null, max: LONG[k][2] || null }), { label: '一段多長' })), h('div.cowrite-set', h('b', '輪流的順序'), h('ol.cowrite-order', orderOf(app, w).map((p, i, a) => h('li', { key: p }, h('span', String(i + 1)), h('b', { 'data-no-hans': '' }, app.room.nameOf(p)), i ? iconBtn('arrow-up', '往前移', () => { const l = [...a]; l.splice(i - 1, 0, l.splice(i, 1)[0]); set({ order: l }); }) : null))), many ? pickPeople(app.room, orderOf(app, w), (l) => { if (l.length) set({ order: l }); }) : null), d.blind ? h('p.cowrite-fine', '這一本是蓋著寫的，按「寫完了」才會打開。') : null) : null,
        own && t === 'oc' && many ? section('改動要誰同意', { key: 'own' }, h('div.cowrite-set', pickPeople(app.room, owners(app, w), (l) => { if (l.length) set({ own: l }); }))) : null,
        own && t === 'world' ? section('分類', { key: 'cats' }, list((d.cats || []).map((c) => row({ key: c.id, title: c.n, value: String(s.list('entry', { parent: id }).filter((e) => e.data.cat === c.id).length), onclick: (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改名字', run: async () => { const x = await stage.ask({ title: '分類', value: c.n, max: 8 }); if (x) set({ cats: d.cats.map((y) => (y.id === c.id ? { ...y, n: x } : y)) }); } }, { icon: 'trash', label: '拿掉這個分類', bad: true, sub: '裡面的詞條會留著', run: () => set({ cats: d.cats.filter((y) => y.id !== c.id) }) }]) })), d.cats.length < 12 ? row({ key: 'add', icon: 'plus', title: '加一個分類', chevron: false, onclick: async () => { const x = await stage.ask({ title: '新的分類', placeholder: '例如：語言', max: 8 }); if (x) set({ cats: [...d.cats, { id: 'c' + Date.now().toString(36), n: x }] }); } }) : null)) : null,
        ...more.map((f) => f(w, own)),
        own ? h('div', { key: 'z' }, list(t !== 'oc' ? row({ icon: w.state === 'done' ? 'pencil' : 'check', title: w.state === 'done' ? '再打開來寫' : t === 'script' ? '劇本定稿' : '寫完了', sub: w.state === 'done' ? null : '排成最後的樣子，加上版權頁', chevron: false, onclick: app.run(async () => { const on = w.state !== 'done'; if (on && !partsOf(app, w).length && t !== 'world') { app.toast('裡面還沒有字'); return; } await s.save(id, { state: on ? 'done' : '', data: { ended: on ? Math.round(s.now()) : null } }, { force: true }); v.close(); }) }) : null, row({ icon: 'trash', title: '刪掉這一本', bad: true, chevron: false, onclick: () => { const n = w.title || TYPES[t].name; v.close(); gone?.(); s.drop(id).then(() => app.toast('刪掉「' + n + '」了', { action: { label: '復原', run: () => s.restore(id).catch((e) => stage.fail(e)) } }), (e) => stage.fail(e)); } }))) : h('p.cowrite-fine', { key: 'no' }, '開這一本的人和管理者才能改設定。')];
    });
  });
}
