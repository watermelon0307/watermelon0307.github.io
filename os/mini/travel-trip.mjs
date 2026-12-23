// 翻開一本手帳：左右翻的折頁。封面 → 每天一折（行程）→ 口袋名單 → 照片 → 花費 → 打包。
// 上面那排是目錄：點了翻過去，拿著行程時也是落點。拖拉在 travel-drag.mjs，花費在 travel-cost.mjs，照片與打包在 travel-pages.mjs，行程的面板在 travel-stop.mjs。
import { h, icon, btn, paint, textBtn, time, avatars } from '../social/kit.mjs';
import { markCount, myMark } from './store.mjs';
import { see, uploads } from './album-photos.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { daysOf } from './travel-ics.mjs';
import { crew, editTrip, face, nameFor, span, when } from './travel.mjs';
import { Carry, slot } from './travel-drag.mjs';
import { editStop, glyphFor, openStop, wayIcon } from './travel-stop.mjs';
import { addCost, costPage, ledgerSetup } from './travel-cost.mjs';
import { addPhotos, addThings, packPage, photoPage, viewPhoto } from './travel-pages.mjs';

const WEEK = ['日', '一', '二', '三', '四', '五', '六'], MONTH = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const REST = [['pocket', '口袋', 'map-pin'], ['photos', '照片', 'images'], ['cost', '花費', 'coins'], ['pack', '打包', 'luggage']];

export function openTrip(app, id, item = null) {
  const s = app.store, name = nameFor(app);
  return app.push((v) => {
    const eye = see(v.body), q = uploads(app.room.id); v.on(eye.stop); v.el.classList.add('tv-trip'); let at = null, panes = [], near = new Set(), late = false, first = true;
    // 每一折拿到的東西
    const t = { app, s, id, v, eye, q, name, get trip() { return s.get(id); }, get lock() { return locked(app); }, get days() { const d = s.get(id)?.data || {}; return daysOf(d.from, d.to); }, stops: (day) => s.list('stop', { parent: id }).filter((x) => (day ? x.data.day === day : !x.data.day)), get crew() { return crew(app, s.get(id)); }, go: (k, o) => go(k, o), get at() { return at; }, fail: oops(app, () => v.redraw()) };
    const strip = h('nav.tv-tabs', { 'aria-label': '目錄' }), leaf = h('div.tv-leaf', { onpointerdown: (e) => carry.down(e), ontouchmove: (e) => carry.hold(e), onscroll: () => { raf ||= requestAnimationFrame(here); }, oncontextmenu: (e) => { if (e.target.closest('[data-i]')) e.preventDefault(); } }); let raf = 0;
    leaf.addEventListener('click', (e) => { if (carry.eat) { e.stopPropagation(); e.preventDefault(); } }, true);

    const carry = new Carry(leaf, { host: v.el, tabs: strip, may: () => !locked(app), onturn: (n) => { const i = panes.findIndex((p) => p.k === at) + n; if (panes[i]?.day || panes[i]?.k === 'pocket') go(panes[i].k); },
      ondrop: (r, sid, tapped) => {
        const x = s.get(sid); if (tapped && x) { menu(x); } if (!r || !x) { flush(); return; }
        const key = r.tab || r.list, day = key === 'pocket' ? null : key; let pos;
        if (r.tab) { const list = t.stops(day).filter((y) => y.id !== sid); if ((x.data.day || null) === day) { flush(); return; } pos = s.after(list); } else pos = slot(s, r.before, r.after);
        s.save(sid, { pos, data: { day } }, { force: true }).catch(t.fail); v.redraw.now(); late = false;
        if (r.tab) app.toast('移到' + label(key), { action: { label: '去看', run: () => go(key) } });
        else if (day && x.data.t) { const list = t.stops(day), i = list.findIndex((y) => y.id === sid), before = list.slice(0, i).reverse().find((y) => y.data.t), after = list.slice(i + 1).find((y) => y.data.t); if ((before && before.data.t > x.data.t) || (after && after.data.t < x.data.t)) app.toast('時間和順序不合', { action: { label: '改時間', run: () => editStop(t, s.get(sid)) } }); }
      } });
    const flush = () => { if (late) { late = false; v.redraw(); } };
    v.on(() => { carry.stop(); cancelAnimationFrame(raf); }); v.on(s.on(() => { if (carry.on) late = true; else v.redraw(); })); v.on(q.on(() => { if (!carry.on) v.redraw(); }));
    const menu = (x) => app.stage.menu(leaf.querySelector(`[data-i="${x.id}"]`), [{ icon: 'pencil', label: '編輯', run: () => editStop(t, x) }, { icon: 'move', label: '移到…', run: () => move(x) }, { icon: x.state ? 'undo' : 'check', label: x.state ? '還沒去' : '去過了', run: () => s.save(x.id, { state: x.state ? '' : 'done' }).catch(t.fail) }]);
    const move = (t.move = async (x) => {
      const to = await app.stage.choose({ title: '移到', value: x.data.day || 'pocket', items: [...t.days.map((d) => ({ id: d, icon: 'calendar', title: label(d), sub: t.trip.data.days?.[d] || '' })), { id: 'pocket', icon: 'map-pin', title: '口袋名單' }] });
      if (!to || to === (x.data.day || 'pocket')) return false; const day = to === 'pocket' ? null : to; s.save(x.id, { pos: s.after(t.stops(day)), data: { day } }, { force: true }).catch(t.fail); app.toast('移到' + label(to), { action: { label: '去看', run: () => go(to) } }); return true;
    });
    const label = (t.label = (k) => (k === 'pocket' ? '口袋名單' : ((d) => d.getMonth() + 1 + ' 月 ' + d.getDate() + ' 日')(new Date(time.fromKey(k)))));

    // ---------- 翻頁 ----------
    const spot = (el) => el.offsetLeft - (leaf.clientWidth - el.offsetWidth) / 2;
    const go = (k, { smooth = true } = {}) => { const el = leaf.querySelector(`[data-p="${k}"]`); if (el) leaf.scrollTo({ left: spot(el), behavior: smooth && !still() ? 'smooth' : 'auto' }); };
    const here = () => { raf = 0; const mid = leaf.scrollLeft + leaf.clientWidth / 2; let best = null, far = 1e9; for (const el of leaf.children) { const d = Math.abs(el.offsetLeft + el.offsetWidth / 2 - mid); if (d < far) { far = d; best = el; } } if (best && best.dataset.p !== at) { at = best.dataset.p; mark(); } };
    const mark = () => {
      const i = panes.findIndex((p) => p.k === at); let more = false; for (const p of panes.slice(Math.max(0, i - 1), i + 3)) if (!near.has(p.k)) { near.add(p.k); more = true; }
      for (const b of strip.children) { const on = b.dataset.k === at; b.classList.toggle('on', on); if (on) { b.setAttribute('aria-current', 'page'); const x = b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2; if (!carry.on) strip.scrollTo({ left: x, behavior: first || still() ? 'auto' : 'smooth' }); } else b.removeAttribute('aria-current'); }
      foot(); if (more && !carry.on) v.redraw();
    };
    const foot = () => {
      if (locked(app)) { v.foot(null); return; } const day = panes.find((p) => p.k === at)?.day, days = t.days;
      if (at === 'cover') v.foot(btn(days.length ? '翻開' : '定日期', () => (days.length ? go(days.includes(time.dayKey()) ? time.dayKey() : days[0]) : editTrip(app, t.trip)), { block: true, icon: days.length ? 'book-open' : 'calendar', key: 'c' }));
      else if (at === 'photos') v.foot(btn('放照片', app.run(() => addPhotos(t)), { kind: 'main', block: true, icon: 'image-plus', key: 'h' }));
      else if (at === 'cost') v.foot(btn('記一筆', () => addCost(t), { kind: 'main', block: true, icon: 'plus', key: 'm' }));
      else if (at === 'pack') v.foot(btn('加物品', () => addThings(t), { kind: 'main', block: true, icon: 'plus', key: 'p' }));
      else v.foot(btn(day ? '加行程' : '加景點', () => editStop(t, null, day || null), { kind: 'main', block: true, icon: 'plus', key: 's' }));
    };
    t.foot = foot;

    v.right(app.more(() => { const trip = t.trip; if (!trip) return []; const lock = locked(app); return [!lock && { icon: 'pencil', label: '編輯旅行', run: () => editTrip(app, trip) }, !lock && { icon: 'wallet', label: '匯率與預算', run: () => ledgerSetup(t) }, { icon: 'image', label: '行程圖', run: () => import('./travel-share.mjs').then((m) => m.poster(t)).catch(t.fail) }, t.days.length > 0 && { icon: 'calendar-plus', label: '加入行事曆', run: () => import('./travel-share.mjs').then((m) => m.toCalendar(t)).catch(t.fail) }, !lock && (app.lead || trip.author === app.me) && { icon: 'trash', label: '刪除旅行', bad: true, run: remove }]; }, { share: () => t.trip }));
    const remove = async () => { if (!await app.stage.confirm({ title: '刪除「' + t.trip.title + '」？', text: '行程、照片、花費會一起刪除。', ok: '刪除', danger: true })) return; const gone = id; v.close(); try { await s.drop(gone); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(gone).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } };

    // ---------- 畫 ----------
    v.draw(() => {
      const trip = t.trip; if (!trip) return h('p.tv-lost', '這本手帳已經刪除了'); const days = t.days, today = time.dayKey(); v.title(trip.title, { sub: span(trip.data) });
      panes = [{ k: 'cover' }, ...days.map((day, i) => ({ k: day, day, i })), ...REST.map(([k]) => ({ k }))]; if (!panes.some((p) => p.k === at)) at = 'cover';
      if (first) { const x = item && s.get(item); at = x ? (x.kind === 'stop' ? (days.includes(x.data.day) ? x.data.day : 'pocket') : { cost: 'cost', photo: 'photos', pack: 'pack' }[x.kind]) || 'cover' : days.includes(today) ? today : 'cover'; const i = panes.findIndex((p) => p.k === at); for (const p of panes.slice(Math.max(0, i - 1), i + 3)) near.add(p.k); }
      paint(strip, [h('button', { key: 'cover', data: { k: 'cover' }, onclick: () => go('cover'), 'aria-label': '封面' }, icon('book-open'), h('small', '封面')), ...days.map((day) => { const d = new Date(time.fromKey(day)); return h('button.day', { key: day, data: { k: day, drop: day }, class: [day === today && 'today', (d.getDay() + 6) % 7 > 4 && 'end'], onclick: () => go(day), 'aria-label': label(day) }, h('small', WEEK[d.getDay()]), h('b', String(d.getDate()))); }), ...REST.map(([k, text, glyph]) => h('button', { key: k, data: { k, ...(k === 'pocket' && { drop: 'pocket' }) }, onclick: () => go(k), 'aria-label': text }, icon(glyph), h('small', text)))]);
      paint(leaf, panes.map((p, i) => h('section.tv-fold', { key: p.k, data: { p: p.k }, class: [i % 2 ? 'odd' : 'even', p.k === 'cover' && 'cover', !p.day && p.k !== 'cover' && 'end'], 'aria-label': p.day ? label(p.k) : p.k }, h('div.tv-pane', { data: { scroll: '' } }, near.has(p.k) ? page(p, trip) : null))));
      return [lockBar(app), strip, leaf];
    });
    const page = (p, trip) => (p.k === 'cover' ? coverPage(t, trip) : p.day ? dayPage(t, trip, p.day, p.i) : p.k === 'pocket' ? pocketPage(t) : p.k === 'photos' ? photoPage(t) : p.k === 'cost' ? costPage(t) : packPage(t));
    requestAnimationFrame(() => { if (!v.alive) return; v.redraw.now(); go(at, { smooth: false }); mark(); first = false; const x = item && s.get(item); if (x?.kind === 'stop') openStop(t, x.id); else if (x?.kind === 'photo') viewPhoto(t, x.id); else if (x?.kind === 'cost') addCost(t, x); });
    const size = new ResizeObserver(() => { if (at && !carry.on) go(at, { smooth: false }); }); size.observe(leaf); v.on(() => size.disconnect());
  });
}

// ---------- 封面那一折 ----------
function coverPage(t, trip) {
  const { app, name } = t, d = trip.data, w = when(d), people = t.crew, stops = t.s.list('stop', { parent: trip.id });
  return h('div.tv-cov', { key: 'cov' }, face(trip, { eye: t.eye, big: true }),
    h('div.tv-cov-x', h('div.tv-cov-top', h('b', span(d) || '還沒定日期'), w.k !== 'none' && h('span', w.k === 'soon' ? w.n + ' 天後' : w.k === 'now' ? '第 ' + w.n + ' 天' : w.b)),
      h('div.tv-cov-who', avatars(people.map((id) => app.room.person(id)), 26, 6), h('span', { 'data-no-hans': '' }, people.length > 3 ? people.length + ' 人' : people.map(name).join('、'))),
      trip.body && h('p.tv-note', { 'data-no-hans': '' }, trip.body),
      t.days.length > 0 && h('ol.tv-toc', t.days.map((day) => { const x = new Date(time.fromKey(day)), list = stops.filter((y) => y.data.day === day), done = list.length && list.every((y) => y.state); return h('li', { key: day }, h('button', { onclick: () => t.go(day), class: done && 'done' }, h('b', x.getMonth() + 1 + '.' + x.getDate()), h('span.so-clip', { 'data-no-hans': '' }, d.days?.[day] || list.map((y) => y.title).slice(0, 3).join('、') || '還沒安排'), done ? icon('check', 15) : list.length ? h('small', String(list.length)) : null)); }))));
}

// ---------- 一天 ----------
function dayPage(t, trip, day, i) {
  const { app, s } = t, d = new Date(time.fromKey(day)), list = t.stops(day), title = trip.data.days?.[day] || '', pocket = t.stops(null), shots = s.list('photo', { parent: trip.id }).filter((x) => x.data.day === day);
  const rename = async () => { const r = await app.stage.ask({ title: label(day), value: title, label: '這天的標題', placeholder: '嵐山一日', max: 24 }); if (r !== null && r !== title) s.save(trip.id, { data: { days: { ...(s.get(trip.id).data.days || {}), [day]: r || undefined } } }, { force: true }).catch(t.fail); };
  const label = (k) => { const x = new Date(time.fromKey(k)); return x.getMonth() + 1 + ' 月 ' + x.getDate() + ' 日'; };
  let last = '';
  return h('div.tv-day', { key: day },
    h('header', h('b.n', String(d.getDate())), h('span', h('i', MONTH[d.getMonth()] + '月'), h('i', '星期' + WEEK[d.getDay()])), h('small', '第 ' + (i + 1) + ' 天')),
    h(t.lock ? 'p.tv-dt' : 'button.tv-dt', { onclick: t.lock ? undefined : rename, class: !title && 'none', 'data-no-hans': '' }, title || (t.lock ? '' : '這天的標題')),
    h('div.tv-list', { data: { list: day } }, list.map((x) => { const bad = x.data.t && last && x.data.t < last; if (x.data.t) last = x.data.t; return stopRow(t, x, bad); })),
    !list.length && h('div.tv-none', { key: 'none' }, h('p', '這天還沒安排')),
    pocket.length && !t.lock ? h('div.tv-from', { key: 'from' }, h('small', '從口袋拿'), h('div', pocket.slice(0, 8).map((x) => h('button', { key: x.id, onclick: () => s.save(x.id, { pos: s.after(t.stops(day)), data: { day } }, { force: true }).catch(t.fail), 'data-no-hans': '' }, icon('plus', 14), h('span.so-clip', x.title))), pocket.length > 8 && textBtn('全部', () => t.go('pocket')))) : null,
    shots.length ? h('div.tv-shots', { key: 'shots' }, shots.slice(0, 3).map((x, n) => { const img = h('img', { alt: '' }); t.eye.put(img, x.data.blob); return h('button', { key: x.id, keep: true, onclick: () => viewPhoto(t, x.id, shots), 'aria-label': '看照片' }, img, n === 2 && shots.length > 3 ? h('span', '+' + (shots.length - 3)) : null); })) : null);
}
function stopRow(t, x, bad) {
  const d = x.data, sub = [d.mins && (d.mins >= 60 ? Math.floor(d.mins / 60) + ' 小時' + (d.mins % 60 ? ' ' + (d.mins % 60) + ' 分' : '') : d.mins + ' 分鐘'), x.body].filter(Boolean).join('　');
  return h('div.tv-stop', { key: x.id, data: { i: x.id }, class: [x.state && 'done', bad && 'late'] },
    d.how && h('span.tv-how', { 'data-no-hans': '' }, icon(wayIcon(d.how), 15), h('span.so-clip', d.how)),
    h('span.t', d.t || ''), h('button.dot', { role: 'checkbox', 'aria-checked': !!x.state, 'aria-label': '去過 ' + x.title, disabled: t.lock, onclick: () => t.s.save(x.id, { state: x.state ? '' : 'done' }).catch(t.fail) }, h('i', icon(x.state ? 'check' : glyphFor(d.type), 16))),
    h('button.x', { onclick: () => openStop(t, x.id) }, h('b', { 'data-no-hans': '' }, x.title), sub && h('small.so-clip2', { 'data-no-hans': '' }, sub), d.url && h('span.u', icon('link', 13))));
}

// ---------- 口袋名單 ----------
function pocketPage(t) {
  const { app, s } = t, days = new Set(t.days), list = t.stops(null), lost = s.list('stop', { parent: t.id }).filter((x) => x.data.day && !days.has(x.data.day)), want = (x) => markCount(x, 'like');
  const slip = (x) => { const mine = myMark(x, 'like') != null, n = want(x); return h('div.tv-slip', { key: x.id, data: { i: x.id } }, h('button.x', { onclick: () => openStop(t, x.id) }, icon(glyphFor(x.data.type), 18), h('b', { 'data-no-hans': '' }, x.title), x.body && h('small.so-clip3', { 'data-no-hans': '' }, x.body)),
    h('button.want', { 'aria-pressed': mine, 'aria-label': '想去' + (n ? '，' + n + ' 人' : ''), disabled: t.lock, onclick: () => s.mark(x.id, 'like', mine ? null : true).catch(t.fail) }, icon('heart', { class: mine && 'fill', style: { '--i': '17px' } }), n ? h('span', String(n)) : null)); };
  return h('div.tv-pocket', { key: 'pocket' }, h('header.tv-ph', h('h2', '口袋名單'), list.length ? h('small', list.length + ' 個') : null),
    list.length ? h('div.tv-slips', { data: { list: 'pocket' } }, list.map(slip)) : h('div.tv-slips', { key: 'zero', data: { list: 'pocket' } }, h('p.tv-none', '想去的先放這裡')),
    lost.length ? [h('h3.tv-sub', { key: 'lh' }, '不在日期內'), h('div.tv-slips', { key: 'lost' }, lost.map(slip))] : null);
}
