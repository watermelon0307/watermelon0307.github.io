// 交換片單：每個人各包一份，說好的人都交了才一起打開（伺服器在那之前不送內容）。看完一部就打勾、寫一句，都看完有一張小結。
// round 一次交換（data：who 順序就是誰送給誰、n 幾部）· pick 一份片單（data.w＝[{ t 片名, k 比對鍵, c 類別, y 為什麼 }]）· note 看完的感想（parent＝那一份，slot＝第幾部，data.r 評分）
import { h, svg, css, icon, btn, empty, area, field, input, section, stepper, segmented, time } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { star } from '../den/bits.mjs';
import { den } from '../den/store.mjs';
import { pickPeople, locked, lockBar, oops } from './parts.mjs';
import { actor, cover, inDen, mini, namer, pickWork, toDen, who } from './club-kit.mjs';
await css(import.meta.url, './swap.css');

const asWork = (w) => ({ title: w.t, cat: w.c || '', key: w.k });
const TONE = ['#9DB6D6', '#D7A9B5', '#9FBFA8', '#D9BF86', '#B3A8D6', '#D0A088', '#8DB9BD', '#A9B2BF'];
/** 一個包裹。ready＝包好了、open＝打開了；沒包的只有虛線 */
const parcel = (tone, state, o = {}) => svg('svg.sw-box', { viewBox: '0 0 132 104', 'aria-hidden': 'true', 'data-so': '', class: state }, state === 'none'
  ? svg('rect', { x: 9, y: 19, width: 114, height: 76, rx: 8, fill: 'none', stroke: 'var(--ink3)', 'stroke-width': 1.3, 'stroke-dasharray': '4 6', 'stroke-linecap': 'round' })
  : [svg('path', { d: 'M8 24h116v64a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z', fill: TONE[tone] }), svg('path', { d: 'M8 24 20 12h92l12 12z', fill: TONE[tone], style: { filter: 'brightness(1.1)' } }), svg('path', { d: 'M8 24h116', stroke: 'rgba(40,50,70,.18)', 'stroke-width': 1 }),
    svg('path', { d: 'M10 80 34 96M98 26l24 18', stroke: 'rgba(255,255,255,.4)', 'stroke-width': 1.2 }),
    state === 'open' ? svg('path', { d: 'M8 24 26 6l40 18zM124 24 106 6 66 24z', fill: '#FBF8F1', stroke: 'rgba(40,50,70,.16)', 'stroke-width': 1 })
      : svg('g', { fill: 'none', stroke: '#FBF8F1', 'stroke-width': 3, 'stroke-linecap': 'round' }, svg('path', { d: 'M66 12v84M8 56h116' }), svg('path', { d: 'M66 56c-20-18-32-9-24 0 5 6 16 4 24 0c20-18 32-9 24 0-5 6-16 4-24 0M66 56l-10 16M66 56l11 15', 'stroke-width': 2.4 }))]);

// 誰的片單用 of(p)：給的人註銷了就沒有 author，只剩他排第幾個（data.i）
const R = (app, r) => { const s = app.store, ids = r.data.who || [], picks = s.list('pick', { parent: r.id }), of = (p) => p.author || ids[p.data.i - 1], by = new Map(picks.map((p) => [of(p), p])), here = new Set(app.room.people.map((p) => p.id)), need = ids.filter((p) => here.has(p) || by.has(p)), i = ids.indexOf(app.me);
  const open = !!r.data.open && picks.every((p) => !p.sealed); return { ids, by, of, need, open, in: i >= 0, mine: by.get(app.me), from: i >= 0 ? by.get(ids[(i - 1 + ids.length) % ids.length]) : null, to: i >= 0 ? ids[(i + 1) % ids.length] : null, toOf: (p) => ids[(ids.indexOf(p) + 1) % ids.length], notes: (p) => s.list('note', { parent: p.id }) }; };
const label = (r) => r.title || '交換片單';
const seenOf = (R0) => { let a = 0, b = 0; for (const p of R0.by.values()) { a += R0.notes(p).length; b += p.data.w?.length || 0; } return [a, b]; };

export default {
  async open(app, item) {
    home(app); const s = app.store, x = item && s.get(item?.id || item); if (!x) { if (item) app.toast('這次交換已經不在了'); return; }
    const r = x.kind === 'round' ? x : x.kind === 'pick' ? s.get(x.parent) : s.get(s.get(x.parent)?.parent); if (r) openRound(app, r.id);
  },
  brief(app) { const r = app.store.list('round').filter((x) => x.state !== 'done').at(-1); if (!r) return ''; const q = R(app, r); return q.open ? '打開了' : !q.in ? '' : q.mine ? '等對方交' : '還沒交你的'; }
};

function home(app) {
  const s = app.store, name = namer(app);
  app.page((v) => {
    v.title('交換片單', { sub: app.room.title }); v.right(app.more());
    v.draw(() => {
      const lock = locked(app), all = s.list('round').sort((a, b) => b.made - a.made), now = all.filter((r) => r.state !== 'done'), old = all.filter((r) => r.state === 'done');
      v.foot(lock || !all.length ? null : btn('再換一次', () => make(app), { kind: 'main', block: true, icon: 'plus' }));
      if (!all.length) return [lockBar(app), h('div.sw-none', { key: 'none' }, h('div', { 'aria-hidden': 'true' }, parcel(0, 'ready'), parcel(1, 'ready')), h('h2', '互相出一份片單'), h('p', '都交了才會打開'), !lock && btn('開始', () => make(app), { kind: 'main' }))];
      return [lockBar(app), now.length ? h('div.sw-now', { key: 'now' }, now.map((r) => { const q = R(app, r), [a, b] = seenOf(q); return h('button.sw-trade', { key: r.id, onclick: () => openRound(app, r.id) }, h('span.t', h('b', { 'data-no-hans': '' }, label(r)), h('small', r.data.n + ' 部')), boxes(app, r, q, name),
        h('span.st', q.open ? '看了 ' + a + '／' + b + ' 部' : q.in && !q.mine ? '還沒交你的' : q.need.length > q.by.size ? '等 ' + (q.need.length - q.by.size) + ' 個人交' : '其他人都離開了')); })) : null,
        old.length ? section('換過的', { key: 'old' }, h('div.sw-old', old.map((r) => { const q = R(app, r); return h('button', { key: r.id, onclick: () => openRound(app, r.id) }, h('span.fan', { 'aria-hidden': 'true' }, [...q.by.values()].flatMap((p) => (p.data.w || []).slice(0, 2)).slice(0, 4).map((w) => mini(asWork(w)))), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, label(r)), h('small', time.date(time.fromKey(r.data.done) || r.changed))), icon('chevron-right', 16)); }))) : null];
    });
  });
}
const boxes = (app, r, q, name) => h('span.sw-boxes', { class: q.ids.length > 2 && 'many' }, q.ids.map((p, i) => h('span', { key: p }, parcel(i % 8, q.by.has(p) ? q.open ? 'open' : 'ready' : 'none'), h('small.so-clip', { 'data-no-hans': '' }, name(p)))));

async function make(app) {
  const s = app.store, others = app.room.others; if (!others.length) { app.toast('這裡只有你'); return; } const f = { who: app.room.direct ? others.map((p) => p.id) : [], n: 3, title: '' };
  const l = app.stage.sheet({ title: '交換片單', body: () => [!app.room.direct && h('div.so-fld', { key: 'who' }, h('div.lb', h('span', '和誰換'), h('i', f.who.length ? f.who.length + 1 + ' 人' : '最多 8 人')), pickPeople(app.room, f.who, (t) => { if (t.length > 7) { app.toast('一次最多 8 個人'); return; } f.who = t; l.redraw(); foot(); }, { people: others })),
    h('div.sw-line', { key: 'n' }, h('span', '一人幾部'), stepper(f.n, (n) => { f.n = n; l.redraw(); }, { min: 1, max: 5, label: '幾部' })), field('主題', input({ id: 'sw-t', value: f.title, max: 40, placeholder: '下雨天看的', oninput: (t) => { f.title = t; } }), { key: 't' }), f.who.length > 1 && h('p.so-note', { key: 'o' }, '照順序送給下一個人')] });
  const foot = () => l.foot(btn('開始', app.run(async () => { const p = s.add('round', { title: f.title.trim(), data: { who: [app.me, ...f.who], n: f.n } }); await p; l.close(); openRound(app, p.id); app.share(s.get(p.id), f.title.trim() || '交換片單').catch(oops(app)); }), { kind: 'main', block: true, disabled: !f.who.length })); foot();
}

export function openRound(app, id) {
  const s = app.store, name = namer(app); let tab = 'in'; den.ready().then(() => {}, () => {});
  return app.page((v) => {
    const fail = oops(app, () => v.redraw()), act = actor(app, fail), X = () => s.get(id);
    v.right(app.more(() => { const r = X(); if (!r || locked(app)) return []; const q = R(app, r); return [q.mine && !q.open && { icon: 'undo', label: '收回我那份', run: act(async () => { await s.drop(q.mine.id); }) }, r.state === 'done' && { icon: 'image', label: '存成圖片', run: keep }, (r.author === app.me || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: remove }]; }, { share: X }));
    const remove = async () => { if (!await app.stage.confirm({ title: '刪除這次交換？', text: '所有人的片單和感想會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const keep = app.run(async () => { const [{ snap }, { save }] = await Promise.all([import('../social/snap.mjs'), import('../social/media.mjs')]); await save(await snap(v.body.querySelector('.sw-sum'), { scale: 3, bg: true, pad: 20 }), label(X()) + '.png', 'image/png'); });
    v.draw(() => {
      const r = X(); if (!r) { v.foot(null); return empty({ title: '這次交換不在了' }); } const lock = locked(app), q = R(app, r); v.title(label(r), { sub: r.data.n + ' 部' });
      if (!q.open) {
        v.foot(lock || !q.in ? null : q.mine ? btn('改我的片單', () => write(app, r, q.mine), { icon: 'pencil', block: true, key: 'e' }) : btn('包一份給' + name(q.to), () => write(app, r), { kind: 'main', block: true, key: 'w' }));
        return [lockBar(app), h('div.sw-stage', { key: 'wait' }, boxes(app, r, q, name), h('h2', q.in && !q.mine ? '還沒交你的' : q.need.length > q.by.size ? '等 ' + q.need.filter((p) => !q.by.has(p)).map(name).slice(0, 2).join('、') + (q.need.length - q.by.size > 2 ? '…' : '') + ' 交' : '其他人都離開了'), h('p', '都交了才會一起打開')),
          q.mine ? section('給' + name(q.to), { key: 'mine' }, h('div.sw-list', (q.mine.data.w || []).map((w, i) => ticket(app, q, q.mine, w, i, {})))) : null];
      }
      const done = r.state === 'done', got = q.from, tabs = [...(q.in ? [['in', '收到的'], ['out', '送出的']] : []), ...(q.ids.length > 2 || !q.in ? [['all', '全部']] : []), ...(done ? [['sum', '小結']] : [])]; if (!tabs.some(([k]) => k === tab)) tab = tabs[0][0];
      const have = got ? q.notes(got).filter((n) => n.author === app.me) : [], total = got?.data.w?.length || 0; v.foot(done && tab === 'sum' ? btn('存成圖片', keep, { icon: 'image', block: true, key: 'k' }) : null);
      const pack = (p, mine) => h('section.sw-pack', { key: p.id }, h('header', who(app, q.of(p), 32), h('b', { 'data-no-hans': '' }, name(q.of(p)), h('i', ' 給 '), name(q.toOf(q.of(p))))), h('div.sw-list', p.data.w.map((w, i) => ticket(app, q, p, w, i, { mine, act, lock }))));
      return [lockBar(app), tabs.length > 1 && h('div', { key: 'tabs', style: { margin: '0 var(--pad) 18px' } }, segmented(tabs, tab, (k) => { tab = k; v.redraw(); v.body.scrollTop = 0; }, { name: 'sw-tab', label: '看哪一份' })),
        tab === 'in' && got && [h('div.sw-got', { key: 'got' }, h('b', String(have.length)), h('span', '／' + total + ' 部看完'), h('small', { 'data-no-hans': '' }, name(q.of(got)) + '選的')), h('div.sw-list.pad', { key: 'l' }, got.data.w.map((w, i) => ticket(app, q, got, w, i, { mine: true, act, lock })))],
        tab === 'out' && q.mine && h('div.sw-list.pad', { key: 'o' }, q.mine.data.w.map((w, i) => ticket(app, q, q.mine, w, i, { act, lock }))),
        tab === 'all' && [...q.by.values()].map((p) => pack(p, q.toOf(q.of(p)) === app.me)), tab === 'sum' && summary(app, r, q)];
    });
  });
}
/** 一部：封面、為什麼選它；收到的人看完就打勾、寫一句 */
function ticket(app, q, p, w, i, { mine, act, lock }) {
  const x = asWork(w), note = q.notes(p).find((n) => n.slot === String(i)), name = namer(app), have = mine && w.k && inDen(w.k);
  return h('article.sw-tk', { key: p.id + i, class: note && 'done' }, h('span.cov', { 'aria-hidden': 'true' }, cover(x)), h('div', h('b', { 'data-no-hans': '' }, w.t), w.y && h('p', { 'data-no-hans': '' }, w.y),
    note ? h(mine && !lock ? 'button.note' : 'div.note', { onclick: mine && !lock ? () => rate(app, p, i, w, act, note) : undefined }, h('small', { 'data-no-hans': '' }, name(note.author), note.data.r != null && h('span.dn-stars', { role: 'img', 'aria-label': note.data.r / 20 + ' 顆星' }, [0, 1, 2, 3, 4].map((k) => star(Math.max(0, Math.min(1, note.data.r / 20 - k)), 12)))), note.body && h('span', { 'data-no-hans': '' }, note.body))
      : mine && !lock ? h('div.do', btn('看完了', () => rate(app, p, i, w, act), { small: true, kind: 'soft', icon: 'check' }), !have && w.k && btn('放想看', act(async () => { await toDen(x, { state: 'want' }); app.toast('放進你的坑單了'); }), { small: true })) : null));
}
function rate(app, p, i, w, act, old) {
  const s = app.store, f = { r: old?.data.r ?? null, body: old?.body || '' };
  const l = app.stage.sheet({ title: w.t, body: () => [h('div.sw-rate', { key: 'r', role: 'radiogroup', 'aria-label': '評分' }, [1, 2, 3, 4, 5].map((n) => h('button', { key: n, role: 'radio', 'aria-checked': f.r === n * 20, 'aria-label': n + ' 顆星', onclick: () => { f.r = f.r === n * 20 ? null : n * 20; l.redraw(); } }, star(f.r >= n * 20 ? 1 : 0, 34)))), area({ id: 'sw-n', value: f.body, max: 500, rows: 3, label: '感想', placeholder: '看完想說的話', oninput: (t) => { f.body = t; } })],
    foot: [old && btn('還沒看完', act(async () => { await s.drop(old.id); l.close(); }), { class: 'fit' }), btn('存好', act(async () => { const patch = { body: f.body.trim(), data: { r: f.r } }; if (old) await s.save(old.id, patch); else await s.add('note', { parent: p.id, slot: String(i), ...patch }); l.close(); s.sync().catch(() => {}); if (w.k && inDen(w.k)) toDen(asWork(w), { state: 'done' }).catch(() => {}); }), { kind: 'main' })] });
}
/** 小結：誰推的誰看了，得幾顆星 */
const summary = (app, r, q) => { const nm = (id) => app.room.nameOf(id); return h('article.sw-sum', { key: 'sum' }, h('header', h('h2', { 'data-no-hans': '' }, label(r)), h('p', time.fullDate(time.fromKey(r.data.done) || r.changed))), [...q.by.values()].map((p) => { const ns = q.notes(p), rs = ns.filter((n) => n.data.r != null).map((n) => n.data.r); return h('section', { key: p.id }, h('h3', h('span', { 'data-no-hans': '' }, nm(q.of(p))), icon('arrow-right', 14), h('span', { 'data-no-hans': '' }, nm(q.toOf(q.of(p)))), rs.length > 0 && h('em', (rs.reduce((a, b) => a + b, 0) / rs.length / 20).toFixed(1))),
  p.data.w.map((w, i) => { const n = ns.find((k) => k.slot === String(i)); return h('div', { key: i }, mini(asWork(w)), h('span', h('b', { 'data-no-hans': '' }, w.t), n?.body && h('small', { 'data-no-hans': '' }, n.body)), n?.data.r != null && h('i', String(n.data.r / 20))); })); })); };

/** 包一份：選作品、寫理由。寫到一半會留在這台裝置 */
function write(app, r, old) {
  const s = app.store, n = r.data.n, mem = cache('swap.' + r.id), saved = old ? null : mem.get(), w = old ? old.data.w.map((x) => ({ ...x })) : Array.isArray(saved) ? saved : [], q = R(app, r), name = namer(app); while (w.length < n) w.push(null); w.length = n;
  return app.push((v) => {
    v.title('給' + name(q.to)); const keepDraft = () => { if (!old) mem.set(w); };
    const pick = async (i) => { const x = await pickWork(app, { title: '第 ' + (i + 1) + ' 部', skip: w.filter((y, k) => y && k !== i).map((y) => y.k) }); if (x) { w[i] = { t: x.title, k: x.key, ...(x.cat && { c: x.cat }), y: w[i]?.y || '' }; keepDraft(); v.redraw(); } };
    v.draw(() => {
      const full = w.every(Boolean);
      v.foot(btn(old ? '存好' : full ? '包好交出去' : '還差 ' + w.filter((x) => !x).length + ' 部', app.run(async () => { const data = { w: w.map((x) => ({ ...x, y: (x.y || '').trim() })) }; if (old) await s.save(old.id, { data }); else await s.add('pick', { parent: r.id, data }); mem.set(null); await s.sync(); v.close(); }), { kind: 'main', block: true, disabled: !full }));
      return w.map((x, i) => h('section.sw-slot', { key: i }, h('i', String(i + 1)), h('div', h('button.cb-work', { class: !x && 'none', onclick: () => pick(i) }, x && mini(asWork(x)), h('b', { 'data-no-hans': x ? '' : undefined }, x ? x.t : '選作品'), icon(x ? 'chevron-right' : 'plus', 18)), x && area({ key: 'y' + i, value: x.y, max: 200, rows: 2, label: '理由', placeholder: '為什麼選這部', oninput: (t) => { x.y = t; keepDraft(); } }))));
    });
  });
}
