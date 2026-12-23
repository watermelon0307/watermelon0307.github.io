// 做到了：一本集章帖。每做到一件就多一頁：直的日期、大大的題字、紅色的「做到了」；有照片就貼在旁邊那一頁。
import { h, icon, btn, textBtn, field, input, area, switchRow, list, name, time } from '../../social/kit.mjs';
import { pick, blobURL, save } from '../../social/media.mjs';
import { uuid } from '../../social/net.mjs';
import { MiniStore, marks, myMark, markCount } from '../store.mjs';
import { prepare, stash, sendBlob } from '../album/photo.mjs';
import { shot } from '../album/shot.mjs';
import { setType, tall, doneSeal, catOf, mark, dice, chop, guess } from './art.mjs';
import { openWish, frozen } from './one.mjs';

const N = '〇一二三四五六七八九', kan = (n) => (n < 10 ? N[n] : (n < 20 ? '' : N[Math.floor(n / 10)]) + '十' + (n % 10 ? N[n % 10] : ''));
/** 二〇二六年十二月三十一日 */
const inked = (key) => { const [y, m, d] = String(key || '').split('-').map(Number); return d ? [...String(y)].map((c) => N[+c]).join('') + '年' + kan(m) + '月' + kan(d) + '日' : ''; };
const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
const PAGE = [[26, 1, 5], [21, 1, 7], [19, 2, 7], [15.5, 2, 9], [14, 3, 10], [12.5, 4, 11]], BIG = [[46, 1, 5], [36, 1, 7], [32, 2, 8], [26, 3, 10], [21, 4, 12]];
const sayOf = (x, p) => String(marks(x, 'say').find((m) => m.p === p)?.v?.t || '');
const photoOf = (x) => (x.data.blob ? x : null);

/** 一頁：日期在右，題字在中間，章壓在字上，地點在左 */
const leaf = (x, steps, size, fresh) => { const t = setType(x.title, steps);
  return [h('span.when', { key: 'w' }, inked(x.data.done)), h('span.seal', { key: 's', style: { '--turn': (dice(x.id, 7) - .5) * 9 + 'deg' } }, doneSeal({ size, fresh })), tall(t, 'ti'), x.data.place ? h('span.pl', { key: 'p', 'data-no-hans': '' }, x.data.place) : h('span.pl', { key: 'p' }, mark(x.data.cat))]; };

/** 整本：照做到的日子，新的在前。有照片的占一整個跨頁，沒有的兩件湊一個跨頁 */
export function book(app, W) {
  const all = app.store.list('wish', { state: 'done', sort: (a, b) => String(b.data.done).localeCompare(String(a.data.done)) || b.changed - a.changed }), years = [];
  if (!all.length) return h('div.wish-blank', { key: 'blank' }, h('div.wish-spread', h('span.pg'), h('span.pg', h('span.seal', doneSeal({ size: 66 })))), h('h2', '第一頁還空著'), h('p', '做到一件，就在這裡蓋一個章，貼一張那天的照片。'));
  for (const x of all) { const y = String(x.data.done || '').slice(0, 4); if (years.at(-1)?.y !== y) years.push({ y, n: 0, spreads: [], wait: null }); const g = years.at(-1); g.n++; if (photoOf(x)) g.spreads.push([x]); else if (g.wait) { g.wait.push(x); g.wait = null; } else g.spreads.push(g.wait = [x]); }
  const page = (x) => h('button.pg', { key: x.id, class: catOf(x.data.cat).tone, onclick: () => openWish(app, x.id), 'aria-label': x.title + '，' + time.date(time.fromKey(x.data.done)) + '做到了' }, leaf(x, PAGE, 62));
  // 照片那一頁：底下抄一句那天寫的
  const photo = (x) => { const m = marks(x, 'say').filter((o) => o.v?.t), one = m[Math.floor(dice(x.id, 9) * m.length)]; return h('button.pg.ph', { key: 'ph', onclick: () => openWish(app, x.id), 'aria-label': x.title + '的照片' }, h('span.im', { style: { aspectRatio: String(Math.max(one ? .8 : .68, Math.min(1.5, x.data.w / x.data.h || 1))) } }, shot(x, true)), one ? h('span.cap', { 'data-no-hans': '' }, h('span.so-clip3', one.v.t)) : null); };
  return years.map((g) => h('section.wish-year', { key: g.y }, h('header', h('b', g.y), h('span', '做到 ' + g.n + ' 件')), h('div.wish-book', { class: W >= 760 && 'two' }, g.spreads.map((p) => { const x = p[0]; return h('div.wish-spread', { key: x.id }, photoOf(x) ? [page(x), photo(x)] : [page(x), p[1] ? page(p[1]) : h('span.pg', { key: 'none' })]); }))));
}

const signOf = new Set();   // 剛蓋的章才播一次動畫
/** 做到了的那一件 */
export function donePage(app, v, x) {
  const s = app.store, stage = app.stage, mine = sayOf(x, app.me), fresh = signOf.delete(x.id), liked = !!myMark(x, 'like'), n = markCount(x, 'like'), said = app.room.people.filter((p) => sayOf(x, p.id)).concat(marks(x, 'say').filter((m) => !app.room.people.some((p) => p.id === m.p)).map((m) => app.room.person(m.p)));
  const say = async () => { const t = await stage.ask({ title: mine ? '改那一句' : '寫一句', value: mine, placeholder: '那天記得最清楚的是什麼', max: 120, multi: true }); if (t == null) return; try { await s.mark(x.id, 'say', t.trim() ? { t: t.trim() } : null); } catch (e) { stage.fail(e); } };
  const heart = () => s.mark(x.id, 'like', !liked).catch((e) => stage.fail(e)), keep = stage.run(async () => { const { snap } = await import('../../social/snap.mjs'); const node = v.inner.querySelector('.wish-page'); const b = await snap(node, { scale: 3, pad: 0 }); await save(b, (x.title || '願望') + '.png', 'image/png'); });
  if (frozen(app)) v.foot(); else v.foot(btn(null, heart, { icon: 'heart', label: liked ? '不喜歡了' : '喜歡', class: ['fit', 'wish-heart', liked && 'on'], key: 'like' }), btn(mine ? '存成圖片' : '寫一句', mine ? keep : say, { kind: mine ? 'ghost' : 'main', icon: mine ? 'download' : 'pencil', key: mine ? 'keep' : 'say' }));
  const mid = (v.body.clientWidth || app.stage.root.offsetWidth) >= 500, pic = photoOf(x) ? h('button.wish-photo', { key: x.data.blob, style: { aspectRatio: String(Math.max(.72, Math.min(1.9, x.data.w / x.data.h || 1.33))) }, 'aria-label': '看大圖', onclick: () => stage.viewer([{ src: () => blobURL(x.data.blob), caption: x.title }], 0) }, shot(x, true)) : null, page = h('div.wish-page', { key: 'page', class: catOf(x.data.cat).tone }, leaf(x, BIG, 104, fresh));
  return h('div.wish-did', { key: 'did', class: mid && 'mid' }, pic && mid ? h('div.wish-open', { key: 'open' }, page, h('div.l', pic)) : [pic, page],
    h('div.wish-words', { key: 'words' }, said.map((p) => h(p.id === app.me && !frozen(app) ? 'button.w' : 'div.w', { key: p.id, onclick: p.id === app.me && !frozen(app) ? say : undefined, 'aria-label': p.id === app.me ? '改我寫的那一句' : undefined }, h('p', { 'data-no-hans': '' }, sayOf(x, p.id)), h('small', chop(app.room.nameOf(p.id), { size: 22, turn: dice(x.id + p.id) * 24 - 12 }), name(who(app, p.id))))),
      !said.length ? h('p.none', '還沒有人寫那天的事。') : null, n ? h('p.lk', icon('heart', 'fill'), h('span', { 'data-no-hans': '' }, marks(x, 'like').map((m) => who(app, m.p)).join('、')), '喜歡') : null,
      x.data.memory || x.data.step ? h('div.go', x.data.memory ? textBtn('看共同記憶', () => app.open('memory', x.data.memory)) : null, x.data.step ? textBtn('看足跡', () => app.open('trail', x.data.step)) : null) : null));
}

/** 蓋章的那張表。x 是 null＝牆上沒有、但已經做到的事 */
export function finish(app, x) {
  const s = app.store, today = time.dayKey(s.now()), f = { title: x?.title || '', day: x?.data.done || (x?.data.day && x.data.day <= today ? x.data.day : today), place: x?.data.place || '', say: x ? sayOf(x, app.me) : '', photo: null, memory: !x?.data.memory, step: !x?.data.step, id: x?.id || uuid(), blob: uuid(), thumb: uuid() }; let reading = false;
  const old = photoOf(x || { data: {} }), choose = app.run(async () => { const [file] = await pick({}); if (!file || !l.open) return; reading = true; l.redraw(); try { f.photo = await prepare(file); f.sent = false; f.blob = uuid(); f.thumb = uuid(); if (f.photo.exif && f.photo.taken.slice(0, 10) <= today && !f.dated) f.day = f.photo.taken.slice(0, 10); } finally { reading = false; if (l.open) l.redraw(); } });
  const l = app.stage.sheet({ title: '做到了', focus: x ? false : 'input', body: () => [
    x ? h('p.wish-what', { key: 'what', 'data-no-hans': '' }, x.title) : field('做到了什麼', input({ value: f.title, max: 60, placeholder: '例如：一起跑完十公里', label: '做到了什麼', key: 'title', oninput: (t) => { f.title = t; } })),
    h('div.wish-shot', { key: 'shot' }, h('button.p', { onclick: choose, disabled: reading, 'aria-label': f.photo || old ? '換一張照片' : '貼一張那天的照片' }, f.photo ? h('img', { src: f.photo.thumb || f.photo.data, alt: '', key: f.photo.hash || f.photo.data.length }) : old ? shot(old) : [icon('image-plus'), h('span', reading ? '正在讀…' : '貼一張那天的照片')])),
    field('哪一天', input({ type: 'date', value: f.day, label: '哪一天做到的', key: 'day', onchange: (t) => { if (t) { f.day = t; f.dated = true; } } })), field('我想說', area({ value: f.say, max: 120, rows: 2, placeholder: '那天記得最清楚的是什麼', label: '我想說的一句話', key: 'say', oninput: (t) => { f.say = t; } })),
    x?.data.memory && x.data.step ? null : h('div', { key: 'also', style: { height: '18px' } }), x?.data.memory && x.data.step ? null : list(!x?.data.memory && switchRow({ key: 'm', title: '也放進共同記憶', sub: app.room.direct ? '對方也點頭就會留下來' : '大家都點頭就會留下來', on: f.memory, onchange: (on) => { f.memory = on; l.redraw(); } }), !x?.data.step && switchRow({ key: 't', title: '在好友足跡留一步', on: f.step, onchange: (on) => { f.step = on; l.redraw(); } }))],
  foot: () => btn('蓋章', app.run(async () => {
    const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) throw new Error('寫一下做到了什麼。'); if (!f.day) throw new Error('選一天。');
    const data = { done: f.day }; if (f.photo) { const p = f.photo; if (!f.sent) { if (p.thumb) await sendBlob(app.room.id, f.thumb, p.thumb, title); await sendBlob(app.room.id, f.blob, p.data, title); stash(f.blob, p.data); if (p.thumb) stash(f.thumb, p.thumb); f.sent = true; } Object.assign(data, { blob: f.blob, thumb: p.thumb ? f.thumb : null, w: p.w, h: p.h, c: p.c }); }
    const pics = data.blob ? { id: data.blob, w: data.w, h: data.h } : old ? { id: old.data.blob, w: old.data.w, h: old.data.h } : null, put = async (key, kind, item) => { try { const st = new MiniStore(app.room.id, key), p = st.add(kind, item); await p; return p.id; } catch (e) { if (e?.code === 'NET') throw e; return null; } };
    if (f.memory && !x?.data.memory && !f.m) f.m = await put('memory', 'memory', { title: title.slice(0, 60), body: f.say.trim(), data: { date: f.day, place: f.place || null, photos: pics ? [pics] : null, who: app.room.people.map((p) => p.id), from: 'wish', item: f.id } });
    if (f.step && !x?.data.step && !f.s) f.s = await put('trail', 'step', { title, data: { date: f.day, place: f.place || null, photo: pics, from: 'wish', item: f.id } });
    if (f.m) data.memory = f.m; if (f.s) data.step = f.s; signOf.add(f.id);
    if (x) await s.save(x.id, { state: 'done', data }); else await s.add('wish', { title, state: 'done', data: { cat: guess(title), ...data } }, f.id); if (f.say.trim()) await s.mark(f.id, 'say', { t: f.say.trim() }); else if (x && sayOf(x, app.me)) await s.mark(f.id, 'say', null);
    l.close(); if (!x) openWish(app, f.id); if ((f.memory && !x?.data.memory && !f.m) || (f.step && !x?.data.step && !f.s)) app.toast('蓋好章了，共同記憶或足跡那邊沒有放成，之後可以從那裡加');
  }), { kind: 'main', block: true, icon: 'stamp' }) });
}
export const finishNew = (app) => finish(app, null);
