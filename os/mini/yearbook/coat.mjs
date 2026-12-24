// 書的外面和開一本新的：封面（布、版面、字、照片、書腰）、挑一段時間、要放進什麼。
//   coat(c)               換封面：先在上面試，按「換上」才存，大家不會被每一次試色打擾
//   start(app, done)      編一本：挑時間、看有多少東西、取書名 → 排好 → done(id)
import { h, btn, field, input, chips, list, switchRow, waiting, broken, time } from '../../social/kit.mjs';
import { uuid } from '../../social/net.mjs';
import { face } from '../collage/type.mjs';
import { choosePhotos } from '../collage/photos.mjs';
import { plus } from '../calendar/days.mjs';
import { CLOTHS, COVERS, paintCover } from './cover.mjs';
import { gather, assemble, titleFor, spanText, tripOf } from './compile.mjs';
import { lookOf } from './book.mjs';
import { shot } from './shots.mjs';

const TYPES = ['song', 'kai', 'hei', 'yuan'];
const cloths = (at, pick) => h('div.yb-cloths', { role: 'radiogroup', 'aria-label': '書布' }, CLOTHS.map(([c, n], i) => h('button', { key: i, role: 'radio', 'aria-checked': i === at, 'aria-label': n, onclick: () => pick(i) }, h('i', { style: { background: c } }), h('span', n))));

export function coat(c) {
  const { app } = c, x0 = c.get(); if (!x0) return null; let title = x0.title, cv = { l: 'label', c: 0, ...x0.data.cover }; const st = () => { const x = c.get() || x0; return Object.assign(lookOf(app, x), { title: title || '回憶冊', cover: cv }); };
  return app.push((v) => {
    v.el.classList.add('yb', 'yb-coat'); v.title('封面'); const set = (p) => { cv = { ...cv, ...p }; for (const k in cv) if (cv[k] == null || cv[k] === '') delete cv[k]; cv.c ??= 0; cv.l ??= 'label'; v.redraw(); };
    v.foot(btn('換上這個封面', app.run(async () => { if (!title.trim()) return app.toast('書名不能空著'); if (await c.change({ title: title.trim(), data: { cover: cv } }, { force: true })) v.close(); }), { kind: 'main', block: true }));
    v.draw(() => {
      const wide = v.body.clientWidth >= 640, W = wide ? 280 : 196, b = st(), sig = JSON.stringify([b.title, cv, b.span, b.names, b.year]), pics = cv.l === 'plate' || cv.l === 'band';
      return h('div.yb-coatbox', h('div.yb-front', { key: 'front' }, shot('cover', sig, W, Math.round(W * 4 / 3), (px) => paintCover(b, { px }), 'cover')),
        h('div.yb-set', { key: 'set' }, field('書名', input({ key: 't', value: title, max: 24, raw: true, label: '書名', oninput: (t) => { title = t; v.redraw(); } })), field('布', cloths(cv.c ?? 0, (i) => set({ c: i }))),
          field('書名怎麼放', h('div.yb-covers', { role: 'radiogroup', 'aria-label': '書名怎麼放' }, COVERS.map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': cv.l === k, 'aria-label': n, onclick: () => set({ l: k }) }, shot('k' + k, sig + k, 66, 88, (px) => paintCover({ ...b, cover: { ...cv, l: k } }, { px }), 'cover'), h('span', n))))),
          pics && h('div', { key: 'pic', style: { marginBottom: '20px' } }, btn(cv.p ? '換封面照片' : '放一張照片', app.run(async () => { const [p] = await choosePhotos(app, { max: 1, title: '封面照片' }); if (p) set({ p: { b: p.b, w: Math.round(p.w), h: Math.round(p.h) } }); }), { kind: 'soft', icon: 'image', block: true })),
          cv.l === 'band' && field('書腰上的話', input({ key: 'b', value: cv.b || '', max: 32, raw: true, label: '書腰上的話', placeholder: '一起過的日子，都在這裡。', oninput: (t) => set({ b: t }) })),
          field('字體', chips(TYPES.map((k) => [k, face(k).name]), cv.f || 'song', (k) => set({ f: k }), { line: true, label: '書名的字體' })), field('小字', input({ key: 's', value: cv.s ?? '', max: 28, raw: true, label: '小字', placeholder: b.span, oninput: (t) => set({ s: t || null }) }), { hint: '不寫就放日期' })));
    });
  });
}

// ---------- 開一本 ----------
const key = (y, m, d) => y + '-' + String(m).padStart(2, '0') + '-' + String(d).padStart(2, '0'), monthEnd = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
function periods(app) {
  const now = time.dayKey(app.store.now()), y = +now.slice(0, 4), m = +now.slice(5, 7), out = [], back = (n) => { let a = m - n + 1, b = y; while (a < 1) { a += 12; b--; } return key(b, a, 1); };
  if (m > 1 || +now.slice(8) > 7) out.push({ k: 'year', name: '今年', from: key(y, 1, 1), to: m === 12 ? key(y, 12, 31) : now }); out.push({ k: 'last', name: '去年', from: key(y - 1, 1, 1), to: key(y - 1, 12, 31) }); if (m !== 12 && m > 2) out.push({ k: 'half', name: '最近半年', from: back(6), to: now }); if (m === 12) out.push({ k: 'half', name: '下半年', from: key(y, 7, 1), to: key(y, 12, 31) });
  out.push({ k: 'month', name: '這個月', from: key(y, m, 1), to: key(y, m, monthEnd(y, m)) }); return out;
}
const PARTS = [['trip', '旅行', '趟'], ['memory', '共同記憶', '則'], ['photo', '照片', '張'], ['quote', '日記裡的句子', '句'], ['num', '數字和時間軸', ''], ['faces', '寫給對方的一頁', '']];

export function start(app, done) {
  const now = time.dayKey(app.store.now()), ps = periods(app); let at = ps[0], own = { from: plus(now, -30), to: now }, trip = null, trips = null, title = null, cov = { c: Math.abs(+now.slice(5, 7) * 3 + app.store.list('book').length) % CLOTHS.length, l: 'label' }, got = null, err = null, busy = '', turn = 0; const want = Object.fromEntries(PARTS.map(([k]) => [k, 1])), id = uuid();
  return app.push((v) => {
    v.el.classList.add('yb', 'yb-new'); v.title('編一本'); const span = () => (at.k === 'own' ? own : at.k === 'trip' ? { from: trip.from, to: trip.to } : at), name = () => (title != null && title.trim() ? title : titleFor(span().from, span().to, at.k === 'trip' ? trip.t : null));
    const read = async () => { const me = ++turn, s = span(); got = null; err = null; v.redraw(); if (!(s.from <= s.to)) return; try { const g = await gather(app, s.from, s.to); if (me !== turn || !v.alive) return; got = g; if (!trips) { trips = (g.f.stores.travel?.list('trip') || []).filter((t) => t.data.from && t.data.from <= now).map((t) => Object.assign({ t }, tripOf(g.f.stores.travel, t))).sort((a, b) => (a.from < b.from ? 1 : -1)); } } catch (e) { if (me === turn) err = e; } if (v.alive) v.redraw(); };
    const pick = async (k) => { if (k === 'trip') { const g = await app.stage.choose({ title: '哪一趟旅行', items: trips.map((t, i) => ({ value: i, title: t.t.title || t.t.data.dest, sub: t.when })) }); if (g == null) return v.redraw(); trip = trips[g]; at = { k: 'trip' }; } else at = ps.find((p) => p.k === k) || { k: 'own' }; read(); };
    const make = app.run(async () => {
      busy = '正在排頁面…'; v.redraw(); try { const { title: t, data } = await assemble(app, got, { want, title: name(), trip: at.k === 'trip' ? trip.t : null }), s = span(), hero = Object.values(data).filter((p) => p.ph?.length).flatMap((p) => p.ph).find((p) => p.w && p.h && p.w / p.h < 1.6), cover = { ...cov, ...(hero && { p: { b: hero.b, w: hero.w, h: hero.h } }) };
        busy = '正在存…'; v.redraw(); await app.store.add('book', { title: t, data: { from: s.from, to: s.to, cover, ...data } }, id); v.close(); done(id); } finally { busy = ''; if (v.alive) v.redraw(); }
    }); read();
    v.draw(() => {
      const s = span(), n = got?.count, some = n && (n.trip || n.memory || n.photo || n.quote), W = 148, look = lookOf(app, { title: name(), data: { from: s.from, to: s.to, cover: cov } }), bad = at.k === 'own' && !(own.from <= own.to);
      v.foot(btn(busy || '排好這一本', make, { kind: 'main', block: true, disabled: !!busy || !got || bad }));
      return [h('div.yb-front', { key: 'front' }, shot('cover', JSON.stringify([look.title, cov, look.span]), W, Math.round(W * 4 / 3), (px) => paintCover(look, { px }), 'cover')),
        h('div.yb-set', { key: 'set' }, field('哪一段時間', chips([...ps.map((p) => [p.k, p.name]), ...(trips?.length ? [['trip', '一趟旅行']] : []), ['own', '自己挑']], at.k, pick, { label: '哪一段時間' }), { hint: bad ? '開始要在結束之前' : spanText(s.from, s.to) }),
          at.k === 'own' && h('div.yb-dates', { key: 'dates' }, field('從', input({ key: 'a', type: 'date', value: own.from, label: '從哪一天', onchange: (x) => { if (x) { own = { ...own, from: x }; read(); } } })), field('到', input({ key: 'z', type: 'date', value: own.to, label: '到哪一天', onchange: (x) => { if (x) { own = { ...own, to: x }; read(); } } }))),
          field('書名', input({ key: 'title', value: title ?? '', max: 24, raw: true, label: '書名', placeholder: name(), oninput: (x) => { title = x; v.redraw(); } })), field('布', cloths(cov.c, (i) => { cov = { ...cov, c: i }; v.redraw(); })),
          field('放進什麼', err ? broken(err, read) : !got && !bad ? waiting('正在找這段時間的東西…') : bad ? null : [!some && h('p.so-note', { key: 'none', style: { margin: '0 0 12px' } }, '這段時間還沒有留下照片和記憶。也可以先開一本空的，自己一頁一頁放。'), list(PARTS.filter(([k]) => !(k === 'trip' && !n.trip) && !(k === 'memory' && !n.memory) && !(k === 'photo' && !n.photo) && !(k === 'quote' && !n.quote)).map(([k, label, u]) => switchRow({ key: k, title: label, sub: u ? n[k] + ' ' + u : k === 'num' ? '這段時間說了幾句話、做了幾件事' : '每個人自己寫', on: !!want[k], onchange: (on) => { want[k] = on; } })))]))];
    });
  });
}
