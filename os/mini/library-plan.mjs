// 一起補番：一條集數軸，大家的頭像站在自己看到的地方，不說誰落後。大家都看完就自動變成一頁入坑紀念冊。
// 一句話、名場面都記得是第幾集的；還沒看到那裡的人，伺服器不送內容，只說「第幾集」。
import { h, svg, icon, btn, empty, field, input, area, segmented, section, time, avatar } from '../social/kit.mjs';
import { den } from '../den/store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { step } from './pace.mjs';
import { paceCard, when } from './pace-ui.mjs';
import { shelf, pass, riders, steps } from './library-core.mjs';
import { actor, cover, int, mini, namer, pickWork, toDen, inDen, unitOf, veil, who } from './club-kit.mjs';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'], of = (x) => x.data.of || 1;
const nth = (x, n) => '第 ' + n + ' ' + unitOf(x.data.cat);

/** 還在這個聊天室、也在補的人；離開的人的進度留著給紀念冊，不算在現在幾個人裡 */
const going = (app, x) => { const here = new Set(app.room.people.map((p) => p.id)); return riders(x).filter((p) => here.has(p)); };

// ---------- 集數軸 ----------
export function track(app, x, { small } = {}) {
  const total = of(x), g = step(x.data.pace, total, app.store.now()), all = going(app, x).map((p) => ({ p, n: Math.min(total, pass(x, p) || 0) }));
  const at = (n) => (n / total) * 100, d = small ? 24 : 32, near = small ? 8 : 9, groups = []; for (const a of all.filter((q) => q.p !== app.me).sort((q, w) => q.n - w.n)) { const last = groups.at(-1); if (last && at(a.n) - at(last.n) < near) last.who.push(a.p); else groups.push({ n: a.n, who: [a.p] }); }
  const mine = all.find((a) => a.p === app.me), ticks = total <= 30 ? Array.from({ length: total - 1 }, (_, i) => i + 1) : [];
  return h('div.lb-track', { key: 'track', class: small && 'small', role: 'img', 'aria-label': all.map((a) => namer(app)(a.p) + '看到' + nth(x, a.n)).join('，'), style: { '--d': d + 'px' } },
    groups.length > 0 && h('div.up', { key: 'up' }, groups.map((q) => h('span', { key: q.who[0], style: { left: at(q.n) + '%' } }, q.who.slice(0, 3).map((p) => avatar(app.room.person(p), d, { plain: true })), q.who.length > 3 && h('em', '+' + (q.who.length - 3))))),
    h('div.rail', { key: 'rail' }, h('i.fill', { style: { width: at(mine?.n || 0) + '%' } }), ticks.map((t) => h('i.k', { key: t, style: { left: at(t) + '%' } })), g && h('i.goal', { style: { left: at(g.to) + '%' } })),
    (mine || (g && !small)) && h('div.dn', { key: 'dn' }, mine && h('span', { style: { left: at(mine.n) + '%' } }, avatar(app.room.person(app.me), d, { plain: true })), g && !small && Math.abs(at(g.to) - at(mine?.n ?? -50)) > 14 && h('small', { style: { left: at(g.to) + '%' } }, h('b', String(g.to)), '本週')));
}
export const planCard = (app, x) => { const g = step(x.data.pace, of(x), app.store.now()), my = pass(x, app.me); return h('button.lb-plan', { key: x.id, onclick: () => openPlan(app, x.id) }, h('span.t', mini(x), h('span.x', h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', g ? when(g) + ' 到' + nth(x, g.to) : going(app, x).length + ' 人在補')), h('em', my == null ? '加入' : my + '/' + of(x))), track(app, x, { small: true })); };

// ---------- 開一次 ----------
export async function makePlan(app, w) {
  const s = app.store; let x = w ? { title: w.title, cat: w.data.cat || '', key: w.data.key } : null; const S = shelf(s.list('work'), app.room.people.map((p) => p.id));
  if (!x && !(x = await pickWork(app, { title: '一起補哪一部', pool: S.want.length ? S.want : S.wants, poolName: '都想看' }))) return;
  const same = s.list('plan', { where: (p) => p.data.key === x.key && p.state !== 'done' })[0]; if (same) { openPlan(app, same.id); return; }
  await den.ready().catch(() => {}); const own = inDen(x.key), f = { of: own?.progress?.of || '', per: 3, day: 0, t: '21:00', at: own?.progress?.n || 0 }; let bad = '';
  const u = unitOf(x.cat), l = app.stage.sheet({ title: '一起補', body: () => [
    h('div.cb-work', { key: 'w' }, mini(x), h('b', { 'data-no-hans': '' }, x.title)),
    field('共幾' + u, input({ id: 'lb-of', value: f.of, mode: 'numeric', max: 4, raw: true, placeholder: '輸入' + u + '數', oninput: (t) => { f.of = int(t, 3000); if (bad) { bad = ''; l.redraw(); } } }), { error: bad, key: 'of' }),
    h('div.pc-num', { key: 'per' }, h('span', '每週看'), input({ value: f.per, mode: 'numeric', max: 3, raw: true, label: '每週多少', oninput: (t) => { f.per = int(t, 200); } }), h('span', u)),
    h('div.so-fld', { key: 'day' }, h('div.lb', '對進度的日子'), h('div.pc-days', { role: 'radiogroup', 'aria-label': '星期' }, [1, 2, 3, 4, 5, 6, 0].map((d) => h('button', { key: d, role: 'radio', 'aria-checked': f.day === d, 'aria-label': '星期' + WEEK[d], onclick: () => { f.day = d; l.redraw(); } }, WEEK[d])))),
    field('時間', input({ type: 'time', value: f.t, onchange: (t) => { f.t = t; } }), { key: 't' }),
    h('div.pc-num', { key: 'at' }, h('span', '我看到第'), input({ value: f.at, mode: 'numeric', max: 4, raw: true, label: '我看到第幾' + u, oninput: (t) => { f.at = int(t, 3000); } }), h('span', u))],
  foot: btn('開始', app.run(async () => {
    if (!(f.of > 0)) { bad = '填一下總共幾' + u; l.redraw(); return; } const at = Math.min(f.of, f.at);
    const add = s.add('plan', { title: x.title, data: { key: x.key, cat: x.cat || null, of: f.of, at, pace: f.per > 0 ? { from: time.dayKey(s.now()), at, per: f.per, day: f.day, t: f.t || null } : null } }); await add; await s.sync().catch(() => {}); l.close(); openPlan(app, add.id); app.toast('開始了', { action: { label: '發到聊天', run: () => app.share(s.get(add.id)).catch(oops(app)) } });
  }), { kind: 'main', block: true }) });
}

// ---------- 補到一半 ----------
export function openPlan(app, id) {
  const s = app.store; den.ready().catch(() => {}); let was = s.get(id)?.state;
  return app.page((v) => {
    const fail = oops(app, () => v.redraw()), act = actor(app, fail), X = () => s.get(id); v.title('');
    const own = (x) => x.author === app.me || app.lead;
    v.right(app.more(() => { const x = X(); if (!x || locked(app)) return []; const mine = myMark(x, 'pass') != null; return [mine && { icon: 'pencil', label: '改集數', run: jump }, { icon: 'messages', label: '討論室', run: () => app.open('talk', { title: x.title, cat: x.data.cat, key: x.data.key }) }, own(x) && { icon: 'book-open', label: '完結，做成紀念冊', run: act(() => s.save(id, { state: 'done' })) }, mine && riders(x).length > 1 && { icon: 'x', label: '退出', run: act(() => s.mark(id, 'pass', null)) }, own(x) && { icon: 'trash', label: '刪除', bad: true, run: remove }]; }, { share: X }));
    const remove = async () => { if (!await app.stage.confirm({ title: '刪除這次補番？', text: '大家的進度、一句話和名場面會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const reach = async (n) => {
      const x = X(), t = of(x), to = Math.min(t, n); await s.mark(id, 'pass', { n: to }); s.sync().catch(() => {});
      const i = inDen(x.data.key); if (i) toDen(x, { progress: { n: to, of: i.progress?.of || t, unit: unitOf(x.data.cat) }, ...(to >= t ? { state: 'done' } : ['want', 'heard'].includes(i.state) ? { state: 'doing' } : {}) }).catch(() => {});   // 自己坑單裡那一筆也跟上
    };
    const jump = async () => { const x = X(), t = await app.stage.ask({ title: '看到第幾' + unitOf(x.data.cat), value: String(pass(x, app.me) || ''), mode: 'numeric', max: 4, raw: true }); if (t !== null) reach(int(t, 3000)).catch(fail); };
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ title: '這次補番不在了' }); }
      if (x.state === 'done' && was !== 'done') { was = 'done'; queueMicrotask(() => { if (!v.alive) return; v.close(); openMemory(app, id); app.toast('大家都看完了'); }); }
      const lock = locked(app), my = myMark(x, 'pass')?.n ?? null, t = of(x), u = unitOf(x.data.cat), notes = s.list('say', { parent: id }), scenes = s.list('scene', { parent: id }).sort((a, b) => marks(b, 'up').length - marks(a, 'up').length || a.made - b.made), low = Math.min(t, ...going(app, x).map((p) => pass(x, p) || 0));
      v.foot(lock ? null : my == null ? btn('一起補', act(() => s.mark(id, 'pass', { n: 0 })), { kind: 'main', block: true, icon: 'plus', key: 'in' }) : [btn('寫一句', () => write(app, x), { icon: 'pencil', key: 'w', class: 'fit' }), my < t ? btn('看完' + nth(x, my + 1), act(() => reach(my + 1)), { kind: 'main', key: 'n' }) : btn('等大家看完', null, { disabled: true, key: 'z' })]);
      return [lockBar(app), h('header.lb-work', { key: 'top' }, h('div.cov', cover(x)), h('div', h('h2', { 'data-no-hans': '' }, x.title), h('p', going(app, x).length + ' 人在補・共 ' + t + ' ' + u), my != null && h('p.big', h('b', String(my)), '／' + t))),
        h('div.lb-lane', { key: 'lane' }, track(app, x)),
        my !== t && paceCard(app, { x, unit: u, at: my || 0, total: t, low, name: '補《' + x.title.slice(0, 80) + '》', key: 'club', lock: lock || my == null, fail }),
        scenes.length ? section('名場面', { key: 'scene' }, h('div.lb-scenes', scenes.map((q) => scene(app, x, q, act, lock)))) : null,
        notes.length ? section('一句話', { key: 'say' }, h('div.lb-says', notes.sort((a, b) => (b.data.at || 0) - (a.data.at || 0) || b.made - a.made).map((q) => said(app, x, q, act, lock)))) : null];
    });
  });
}
const own = (app, x, q, act) => async (e) => { const b = e.currentTarget; app.stage.menu(b, [q.author === app.me && { icon: 'pencil', label: '編輯', run: () => write(app, x, q) }, { icon: 'trash', label: '刪除', bad: true, run: act(() => app.store.drop(q.id)) }]); };
const like = (app, q, kind, glyph, act, lock) => { const on = myMark(q, kind) != null, n = marks(q, kind).length; return h('button.lb-like', { 'aria-pressed': on, 'aria-label': kind === 'up' ? '投這個' : '喜歡', disabled: lock, onclick: act(() => app.store.mark(q.id, kind, on ? null : true)) }, icon(glyph, { class: on && 'fill', style: { '--i': '17px' } }), n ? h('span', String(n)) : null); };
const said = (app, x, q, act, lock) => h('div.lb-say', { key: q.id }, who(app, q.author, 34), h('div', h('small', h('b', { 'data-no-hans': '' }, namer(app)(q.author)), q.data.at ? h('i', nth(x, q.data.at)) : q.data.end ? h('i', '完結') : null), q.sealed ? veil(app, q, act, { unit: unitOf(x.data.cat) }) : h('p', { 'data-no-hans': '' }, q.body)),
  !q.sealed && h('span.do', like(app, q, 'like', 'heart', act, lock), !lock && (q.author === app.me || app.lead) && h('button.so-ib', { 'aria-label': '更多', onclick: own(app, x, q, act) }, icon('more', 18))));
const scene = (app, x, q, act, lock) => h('figure.lb-scene', { key: q.id }, q.sealed ? veil(app, q, act, { unit: unitOf(x.data.cat) }) : [h('blockquote', { 'data-no-hans': '' }, q.body), h('figcaption', h('span', { 'data-no-hans': '' }, q.data.at ? nth(x, q.data.at) + '　' : '', namer(app)(q.author)), like(app, q, 'up', 'star', act, lock), !lock && (q.author === app.me || app.lead) && h('button.so-ib', { 'aria-label': '更多', onclick: own(app, x, q, act) }, icon('more', 18)))]);

/** 寫一句話或提名一個名場面。看到第幾集的內容，沒看到的人拿不到 */
export function write(app, x, old, o = {}) {
  const s = app.store, my = pass(x, app.me) || 0, u = unitOf(x.data.cat), f = { kind: old?.kind || o.kind || 'say', body: old?.body || '', at: old ? old.data.at || 0 : o.end ? 0 : my };
  const l = app.stage.sheet({ title: old ? '編輯' : o.end ? '最後一句' : '寫一句', focus: 'textarea', body: () => [!old && !o.end && segmented([['say', '一句話'], ['scene', '名場面']], f.kind, (k) => { f.kind = k; l.redraw(); }, { name: 'lb-w', label: '寫什麼', key: 'seg' }),
    h('div', { key: 'b', style: { marginTop: old || o.end ? 0 : '16px' } }, area({ id: 'lb-w', value: f.body, max: 300, rows: 3, label: '內容', placeholder: f.kind === 'scene' ? '用文字描述那一幕' : '輸入感想', oninput: (t) => { f.body = t; foot(); } })),
    !o.end && h('div.pc-num', { key: 'at', style: { marginTop: '12px' } }, h('span', '看到第'), input({ value: f.at || '', mode: 'numeric', max: 4, raw: true, label: '第幾' + u, oninput: (t) => { f.at = int(t, of(x)); } }), h('span', u + '才看得到'))] });
  const foot = () => l.foot(btn(old ? '儲存' : '送出', app.run(async () => { const patch = { body: f.body.trim(), data: { at: f.at || null, end: o.end || old?.data.end || null } }; if (old) await s.save(old.id, patch); else await s.add(f.kind, { ...patch, parent: x.id }); l.close(); }), { kind: 'main', block: true, disabled: !f.body.trim() })); foot();
}

// ---------- 紀念冊 ----------
const span = (x) => { const a = time.fromKey(x.data.pace?.from) || x.made, b = time.fromKey(x.data.done) || x.changed; return [Math.min(a, b, x.made), b]; };
const short = (t) => { const d = new Date(t); return d.getFullYear() + '.' + (d.getMonth() + 1) + '.' + d.getDate(); };
export const memoryBook = (app, x) => h('button.lb-book', { key: x.id, onclick: () => openMemory(app, x.id) }, cover(x), h('b.so-clip', { 'data-no-hans': '' }, x.title), h('small', short(span(x)[1])));
/** 每個人一路看過來的線：橫的是日子，直的是集數 */
const curves = (app, x) => {
  const [a, b] = span(x), W = 310, H = 118, t = of(x), px = (m) => 6 + (b > a ? Math.max(0, Math.min(1, (m - a) / (b - a))) : 1) * (W - 12), py = (n) => H - 6 - (Math.min(n, t) / t) * (H - 14), ps = riders(x).slice(0, 8);
  const line = (p) => { const q = steps(x, p); if (!q.length) return ''; let d = 'M' + px(a).toFixed(1) + ' ' + py(0).toFixed(1); for (const k of q) d += 'L' + px(k.t).toFixed(1) + ' ' + py(k.n).toFixed(1); return d; };
  return h('figure.lb-curve', { key: 'curve' }, svg('svg', { viewBox: `0 0 ${W} ${H}`, 'aria-hidden': 'true', 'data-so': '' }, [0, .5, 1].map((k) => svg('path.g', { d: `M0 ${py(t * k)}H${W}` })), ps.map((p, i) => svg('path.l', { d: line(p), class: 'c' + i }))), h('figcaption', h('span', short(a)), h('span', short(b))),
    h('ul', ps.map((p, i) => h('li', { key: p, class: 'c' + i }, h('i'), h('span', { 'data-no-hans': '' }, app.room.nameOf(p))))));
};
export function openMemory(app, id) {
  const s = app.store;
  return app.page((v) => {
    const fail = oops(app, () => v.redraw()), act = actor(app, fail); v.title('紀念冊');
    v.right(app.more(() => { const x = s.get(id); return x && !locked(app) && (x.author === app.me || app.lead) ? [{ icon: 'undo', label: '還沒看完', run: act(async () => { await s.save(id, { state: '' }); v.close(); openPlan(app, id); }) }, { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除這頁紀念？', text: '進度、一句話和名場面會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); } }] : []; }, { share: () => s.get(id) }));
    const keep = app.run(async () => { const [{ snap }, { save }] = await Promise.all([import('../social/snap.mjs'), import('../social/media.mjs')]); const el = v.body.querySelector('.lb-memo'); let img; el.classList.add('shot'); try { img = await snap(el, { scale: 3, bg: true, pad: 20 }); } finally { el.classList.remove('shot'); } await save(img, s.get(id).title + '.png', 'image/png'); });
    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(null); return empty({ title: '這頁紀念不在了' }); }
      const lock = locked(app), [a, b] = span(x), days = Math.max(1, Math.round((new Date(b).setHours(0, 0, 0, 0) - new Date(a).setHours(0, 0, 0, 0)) / 864e5) + 1), wk = Math.max(1, Math.round(days / 7)), u = unitOf(x.data.cat), all = s.list('say', { parent: id }), end = all.filter((q) => q.data.end), way = all.filter((q) => !q.data.end).sort((p, q) => (p.data.at || 0) - (q.data.at || 0) || p.made - q.made), best = s.list('scene', { parent: id }).sort((p, q) => marks(q, 'up').length - marks(p, 'up').length || p.made - q.made);
      v.foot(!lock && myMark(x, 'pass') && !end.some((q) => q.author === app.me) ? [btn('存圖', keep, { icon: 'image', key: 'i', class: 'fit' }), btn('寫最後一句', () => write(app, x, null, { end: true }), { kind: 'main', icon: 'pencil', key: 'e' })] : btn('存成圖片', keep, { icon: 'image', block: true, key: 'i2' }));
      const quote = (q, small, vote) => q.sealed ? h('div', { key: q.id }, veil(app, q, act, { unit: u })) : h('figure', { key: q.id, class: small && 'small' }, h('blockquote', { 'data-no-hans': '' }, q.body), h('figcaption', { 'data-no-hans': '' }, q.data.at ? nth(x, q.data.at) + '　' : '', app.room.nameOf(q.author)), vote && h('span.v', { 'data-snap': 'off' }, like(app, q, 'up', 'star', act, lock)));
      return h('article.lb-memo', { key: 'memo' }, h('header', h('div.cov', cover(x)), h('h2', { 'data-no-hans': '' }, x.title), h('p', short(a) + (days > 1 ? ' – ' + short(b) : '')), h('div.nums', h('span', h('b', String(of(x))), u), h('span', h('b', String(days < 7 ? days : wk)), days < 7 ? '天' : '週'), h('span', h('b', String(riders(x).length)), '人'))),
        days > 1 && riders(x).some((p) => steps(x, p).length) && curves(app, x),
        (best[0] || (!lock && myMark(x, 'pass'))) && h('section', { key: 'best', 'data-snap': best[0] ? undefined : 'off' }, h('h3', '名場面'), best.slice(0, 3).map((q, i) => quote(q, i > 0, true)), best.length > 3 && h('div', { key: 'more', 'data-snap': 'off' }, best.slice(3).map((q) => quote(q, true, true))), !lock && myMark(x, 'pass') && h('button.lb-add', { key: 'add', 'data-snap': 'off', onclick: () => write(app, x, null, { kind: 'scene' }) }, icon('plus', 16), '加名場面')), way.length > 0 && h('section', { key: 'way' }, h('h3', '一路上'), h('ol', way.slice(0, 40).map((q) => h('li', { key: q.id }, h('i', q.data.at ? String(q.data.at) : '·'), q.sealed ? veil(app, q, act, { unit: u }) : h('p', { 'data-no-hans': '' }, q.body, h('small', app.room.nameOf(q.author))))))),
        end.length > 0 && h('section.end', { key: 'end' }, h('h3', '最後'), end.map((q) => quote(q, true))));
    });
  });
}
