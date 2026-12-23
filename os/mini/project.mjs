// 專案管理與共同創作專案：看板、時間軸、文件、進度記錄、里程碑。
//   project-model 計算與存法 · project-setup 範本、設定、里程碑、文件 · project-card 一張卡片 · lanes 看板的拖曳
// 每個專案最上面先說「輪到你」的那一件，下面才是全部。
import { h, icon, iconBtn, btn, segmented, chips, empty, avatar, avatars, pic, progress, css, time, row, section } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { blobURL, putBlob, pickPhotos } from '../social/media.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { here } from './here.mjs';
import { Lanes } from './lanes.mjs';
import { gallery, create, settings, stones, addDoc, visit, DOCS, dueInput, dueOf } from './project-setup.mjs';
import { cardPage, move, advance } from './project-card.mjs';
import { crew, addCrew } from './project-crew.mjs';
import * as M from './project-model.mjs';

const cardsOf = (s, id) => s.list('card', { parent: id }), stonesOf = (s, id) => s.list('stone', { parent: id });

// ---------- 里程碑的線 ----------
function ribbon(p, all, now, { small = false, onclick } = {}) {
  const r = M.ribbon(p, all, now, small ? .12 : .2); if (!r) return null; const pct = (x) => (x * 100).toFixed(2) + '%', show = new Set([r.next, r.dots.at(-1).s, r.dots.filter((d) => d.done).at(-1)?.s].filter(Boolean));
  return h(onclick ? 'button.pj-line2' : 'span.pj-line2', { key: 'ribbon', class: small && 'small', onclick, 'aria-label': '里程碑' + (r.next ? '，下一個：' + r.next.title : '') },
    h('span.track', h('i', { style: { width: pct(r.now) } }), r.dots.map((d) => h('b', { key: d.s.id, class: [d.done && 'done', d.next && 'next', !d.done && d.s.due < now && 'late'], style: { left: pct(d.x) } }))),
    !small && h('span.names', M.tips(r.dots.filter((d) => show.has(d.s)).map((d) => { const u = M.until(d.s.due, now, d.done); return { x: d.x, d, late: u.late, name: d.s.title, note: d.done ? '達成' : u.text }; })).map((t) =>
      h('span', { key: t.d.s.id, class: [t.d.next && 'next', t.side], style: { left: pct(t.left), width: pct(t.w) } }, h('b.so-clip', t.name), h('small.so-clip', { class: t.late && 'late' }, t.note)))));
}
const figure = (p, w) => (p.data.unit && (w.goal || w.have) ? [h('b', M.count(w.have)), w.goal ? h('span', '/ ' + M.goalText(w.goal) + p.data.unit) : h('span', p.data.unit)] : [h('b', String(w.done)), h('span', '/ ' + w.all + ' 完成')]);

// ---------- 首頁 ----------
function home(app) {
  const s = app.store;
  app.page((v) => {
    v.title('專案管理', { sub: app.room.title }); v.right(app.more());
    const make = async (k) => { const id = await create(app, k); if (id) projectPage(app, id); };
    const start = () => { const l = app.stage.sheet({ title: '新增專案', body: gallery((k) => { l.close(); make(k); }) }); };
    v.draw(() => {
      const lock = locked(app), all = s.list('project').map((p) => { const cards = cardsOf(s, p.id); return { p, cards, w: M.whole(p, cards), at: Math.max(p.changed, ...cards.map((c) => c.changed)) }; }).sort((a, b) => !!(a.p.state) - !!(b.p.state) || b.at - a.at);
      v.foot(all.length && !lock ? btn('新增專案', start, { kind: 'main' }) : null);
      if (!all.length) return [lockBar(app), h('div.pj-hello', { key: 'hello' }, h('h2', '想一起做什麼？')), !lock && h('div', { key: 'kinds', style: { padding: '0 var(--pad)' } }, gallery(make))];
      const mine = all.filter((o) => !o.p.state).flatMap((o) => M.turn(o.p, o.cards, app.me).map((c) => ({ ...o, c }))).sort((a, b) => (a.c.due ?? Infinity) - (b.c.due ?? Infinity)).slice(0, 3);
      return [lockBar(app),
        mine.length > 0 && section('輪到你', { key: 'mine' }, h('div.so-list', mine.map(({ p, c }) => { const at = M.laneOf(c, M.lanes(p)), d = M.until(c.due, s.now()); return h('button.so-row.bare', { key: c.id, onclick: () => { projectPage(app, p.id); cardPage(app, p.id, c.id); } }, h('span.so-row-x', h('b', h('span.so-clip', c.title)), h('small', p.title + '・' + at.n)), d && h('span.so-row-v', { class: d.late && 'pj-late' }, d.text), icon('chevron-right', 'chev')); }))),
        section(mine.length ? '專案' : null, { key: 'all' }, h('div.pj-homes', all.map((o) => tile(app, o, () => projectPage(app, o.p.id)))))];
    });
  });
}
function tile(app, { p, cards, w, at }, onclick) {
  const s = app.store, L = M.lanes(p), pics = cards.filter((c) => M.files(c).some((a) => a.m === 'img')).sort((a, b) => b.changed - a.changed).slice(0, 4).map((c) => M.files(c).find((a) => a.m === 'img').b), people = [...new Set(cards.filter((c) => c.duty && !M.done(c, L)).map((c) => c.duty))].map((id) => app.room.person(id)), next = stonesOf(s, p.id).filter((x) => x.state !== 'done' && x.due).sort((a, b) => a.due - b.due)[0], d = next && M.until(next.due, s.now());
  return h('button.pj-tile', { key: p.id, onclick, class: p.state && 'shut' }, p.data.type === 'pic' && pics.length > 0 && h('span.pics', { class: 'n' + pics.length }, pics.map((id) => pic(() => blobURL(id), { key: id }))),
    h('span.hd', h('b.so-clip2', { 'data-no-hans': '' }, p.title), h('small', p.state ? '已收起' : M.KINDS[p.data.type]?.name || '專案')), h('span.fig', figure(p, w), people.length > 0 && avatars(people, 26, 4)), progress(w.part, 1), h('span.ft', next && !p.state ? [h('span.so-clip', next.title), h('span', { class: d.late && 'pj-late' }, d.text)] : h('span', '更新於 ' + time.ago(at))));
}

// ---------- 一個專案 ----------
const TABS = [['board', '看板'], ['time', '時間軸'], ['docs', '文件'], ['log', '進度'], ['crew', '成員']];
function projectPage(app, id, { tab } = {}) {
  const s = app.store, mem = cache('mini.project.' + id), my = mem.get() || {};
  app.page((v) => {
    v.el.classList.add('pj-view'); const fail = oops(app, () => v.redraw()), project = () => s.get(id), live = here(app, id); v.on(live.stop); let at = tab || my.tab || 'board', only = null, into = null, more = 40, first = true;
    const open = (c) => cardPage(app, id, c), lock = () => locked(app) || !!project()?.state; app.locked = lock;
    const go = (t) => { at = t; mem.set({ tab: t === 'time' ? t : 'board' });   // 下次打開還是先看到現在該做的
      first = true; into = null; v.body.scrollLeft = 0; if (v.body.scrollTop > 200) v.body.scrollTop = 0; v.redraw(); };

    // ---- 看板 ----
    const quick = h('input', { 'aria-label': '新增卡片', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } else if (e.key === 'Escape' && into) { into = null; v.redraw(); } } });
    const add = () => {
      const t = quick.value.replace(/\s+/g, ' ').trim(); if (!t) { quick.focus(); return; } const p = project(), l = M.lanes(p), to = l.find((x) => x.id === into) || l[0]; quick.value = '';
      const q = s.add('card', { title: t, parent: id, state: to.id, pos: s.after(cardsOf(s, id)), duty: only === 'me' ? app.me : null, data: M.tags(p).some((g) => g.id === only) ? { tags: [only] } : {} }); q.catch((e) => { quick.value ||= t; fail(e); });
      if (only === 'free' && to.end) only = null; v.redraw.now(); lanes.go(to.id); requestAnimationFrame(() => v.body.querySelector(`[data-i="${q.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })); quick.focus();
    };
    /** 插畫：直接用圖開卡片，一張圖一張卡 */
    const withPics = app.run(async () => {
      const got = await pickPhotos({ max: 9 }); if (!got.length) return; const t = quick.value.trim(), l = M.lanes(project()), k = (l.find((x) => x.id === into) || l[0]).id, pos = s.after(cardsOf(s, id)), out = []; quick.value = '';
      for (const [i, p] of got.entries()) out.push({ kind: 'card', patch: { title: (t && (got.length > 1 ? t + ' ' + (i + 1) : t)) || p.name.replace(/\.\w+$/, '').slice(0, 60) || '未命名', parent: id, state: k, pos: pos + i * 1024, data: { a_p: { b: await putBlob(app.room.id, p.data, p.name), m: 'img', o: 1 } } } });
      await s.many(out);
    });
    const to = (c, laneId, pos) => move(app, project(), c, laneId, pos).catch(fail);
    const lanes = new Lanes(v, {
      locked: lock, card: (c, l) => face(c, l), onopen: open, onadd: (k) => { into = k; v.redraw.now(); quick.focus(); },
      onmove: (c, k, a, b) => to(s.get(c), k, s.between(a, b)),
      onmenu: (c) => { const x = s.get(c), l = M.lanes(project()), i = M.laneOf(x, l); return [...l.filter((y) => y !== i).map((y) => ({ icon: 'arrow-right', label: '移到「' + y.n + '」', run: () => to(x, y.id, s.after(cardsOf(s, id))) })), '-', x.duty !== app.me && { icon: 'user', label: '我來負責', run: () => s.save(c, { duty: app.me }, { force: true }).catch(fail) }, { icon: 'maximize', label: '打開', run: () => open(c) }, { icon: 'trash', label: '刪除', bad: true, run: async () => { try { await s.drop(c); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(c).catch(fail) } }); } catch (e) { fail(e); } } }]; },
      onlane: () => settings(app, id, { only: 'lanes', fail })
    }); v.on(() => lanes.stop());
    const face = (c, l) => {
      const p = project(), a = M.files(c).find((x) => x.m === 'img'), K = M.checks(c), d = M.until(c.due, s.now(), l.done), T = M.tags(p).filter((t) => (c.data.tags || []).includes(t.id)), n = s.list('log', { parent: c.id }).length, u = p.data.unit;
      const bits = [d && !l.done && h('span', { class: d.late ? 'late' : d.soon && 'soon' }, icon('clock', 13), d.text), K.length > 0 && h('span', icon('square-check', 13), K.filter((k) => k.d).length + '/' + K.length), n > 0 && h('span', icon('message-circle', 13), String(n)), u && (c.data.have || c.data.want) ? h('span', M.count(c.data.have || 0) + (c.data.want ? ' / ' + M.count(c.data.want) : '') + ' ' + u) : null].filter(Boolean);
      return h('div.pj-card', a && pic(() => blobURL(a.b), { key: a.b, class: 'cover' + (p.data.type === 'pic' ? ' tall' : '') }), h('div.in', T.length > 0 && h('p.tags', T.slice(0, 3).map((t) => h('span.so-tag', { key: t.id, class: t.t }, t.n))), h('b', { 'data-no-hans': '' }, h('span.so-clip3', c.title)), (bits.length > 0 || c.duty) && h('p.bits', bits, c.duty && avatar(app.room.person(c.duty), 24)), !l.done && c.data.want > 0 && u && progress(c.data.have || 0, c.data.want)));
    };
    const board = (p, cards) => {
      const T = M.tags(p), some = cards.filter((c) => !only || (only === 'me' ? c.duty === app.me : only === 'free' ? !c.duty : (c.data.tags || []).includes(only)));
      const L = M.byLane(p, some).map((l) => ({ id: l.id, name: l.n, tone: l.t, done: l.end, items: l.end ? [...l.items].sort((a, b) => b.changed - a.changed) : l.items, empty: l.end ? '還沒有完成的' : !cards.length && l.id === M.lanes(p)[0].id && !lock() ? h('button.pj-first', { onclick: () => (p.data.type === 'pic' ? withPics() : quick.focus()) }, icon(p.data.type === 'pic' ? 'image-plus' : 'plus', 22), p.data.type === 'novel' ? '第一章' : p.data.type === 'pic' ? '放上第一張' : '第一張卡片') : '空的' }));
      lanes.set({ lanes: L, ordered: true });
      return [cards.length > 5 && h('div.pj-top', { key: 'only' }, chips([[null, '全部'], ['me', '我的'], cards.some((c) => !c.duty) && ['free', '沒人接'], ...T.map((t) => [t.id, t.n])].filter(Boolean), only, (x) => { only = x; v.redraw(); }, { line: true, label: '篩選' })), lanes.el];
    };

    // ---- 時間軸 ----
    const timed = (p, cards) => {
      const t = M.timeline(p, cards, stonesOf(s, id), s.now()), PX = 22, x = (i) => i * PX;
      return [h('div.pj-time', { key: 'time', style: { width: x(t.days) + 'px', '--px': PX + 'px' }, ref: (el) => { if (first) { first = false; requestAnimationFrame(() => { if (el.isConnected) v.body.scrollLeft = Math.max(0, x(t.today) - 90); }); } } },
        h('div.scale', { key: 'scale' }, h('div.m', t.months.map((m) => h('span', { key: m.i, style: { left: x(m.i) + 'px', width: x(m.n) + 'px' } }, h('b', m.label)))), h('div.d', t.ticks.map((k) => h('span', { key: k.i, style: { left: x(k.i) + 'px' } }, String(k.d))), h('span.now', { style: { left: x(t.today) + PX / 2 + 'px' } }, '今天'))),
        h('div.zone', { key: 'zone' }, h('div.lines', { key: 'lines', 'aria-hidden': 'true' }, t.ticks.map((k) => h('i', { key: k.i, style: { left: x(k.i) + 'px' } })), h('i.now', { style: { left: x(t.today) + PX / 2 + 'px' } }), t.stones.map((k) => h('i.stone', { key: k.s.id, class: k.s.state === 'done' && 'done', style: { left: x(k.i) + PX / 2 + 'px' } }))),
        t.stones.length > 0 && h('div.flags', { key: 'flags' }, t.stones.map((k) => h('button', { key: k.s.id, class: k.s.state === 'done' && 'done', style: { left: x(k.i) + PX / 2 + 'px' }, onclick: () => stones(app, id, fail) }, icon(k.s.state === 'done' ? 'check' : 'flag', 13), h('span.so-clip', k.s.title)))),
        h('div.rows', { key: 'rows' }, t.rows.map((r) => { const w = Math.max(PX, x(r.n) - 3), late = !r.done && r.c.due < s.now(); return h('button', { key: r.c.id, class: [r.lane.t, r.done && 'done', late && 'late'], onclick: () => open(r.c.id), 'aria-label': r.c.title + '，' + time.date(r.c.due), style: { marginLeft: x(r.a) + 'px' } }, h('span.bar', { style: { width: w + 'px' } }, h('i', { style: { width: M.portion(r.c, M.lanes(p)) * 100 + '%' } })), h('span.nm', { style: { marginLeft: -w + 10 + 'px' } }, h('span', r.c.title), r.c.duty && avatar(app.room.person(r.c.duty), 20))); }))),
        !t.rows.length && h('div.pj-top', { key: 'none' }, empty({ small: true, icon: 'gantt', title: '還沒有排日期的卡片' })),
        t.loose.length > 0 && h('div.pj-top', { key: 'loose' }, h('div.so-h', h('h2', '未排日期')), h('div.so-list', t.loose.slice(0, more).map((c) => row({ key: c.id, title: c.title, value: M.laneOf(c, M.lanes(p)).n, onclick: () => (lock() ? open(c.id) : plan(c)) })))), t.loose.length > more && btn('再看一些', () => { more += 60; v.redraw(); }, { small: true }))];
    };
    const plan = (c) => { const f = { a: c.data.from || '', b: '' }; const l = app.stage.sheet({ title: c.title, body: () => [h('div.so-fld', h('div.lb', '開始（選填）'), h('input.so-in1', { type: 'date', 'aria-label': '開始', value: f.a, onchange: (e) => { f.a = e.currentTarget.value; } })), h('div.so-fld', h('div.lb', '完成'), h('input.so-in1', { type: 'date', 'aria-label': '完成', value: f.b, onchange: (e) => { f.b = e.currentTarget.value; } }))], foot: [btn('打開卡片', () => { l.close(); open(c.id); }, { class: 'fit' }), btn('排進去', app.run(async () => { const due = dueOf(f.b); if (!due) throw new Error('選一個完成的日期。'); if (f.a && f.a > dueInput(due)) throw new Error('開始比完成還晚，換一天。'); await s.save(c.id, { due, data: { from: f.a || null } }, { force: true }); l.close(); }), { kind: 'main' })] }); };

    // ---- 文件 ----
    const docs = () => {
      const all = s.list('doc', { parent: id }); if (!all.length) return empty({ icon: 'file-text', title: '還沒有文件', text: '設定、大綱、參考圖都能放' });
      return h('div.so-list', { key: 'docs' }, all.map((d) => { const k = DOCS[d.data.app] || DOCS.url; return h('div.so-row.pj-doc', { key: d.id }, h('button.open', { onclick: () => (d.data.u ? visit(app, d.data.u) : app.open(d.data.app, d.data.item)) }, h('span.so-tile', { class: k[2] }, icon(k[1])), h('span.so-row-x', h('b', h('span.so-clip', { 'data-no-hans': '' }, d.title || k[0])), h('small', k[0] + '・' + (d.author === app.me ? '我' : app.room.nameOf(d.author)) + '放的'))),
        !lock() && iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改名字', run: async () => { const t = await app.stage.ask({ title: '顯示名稱', value: d.title, max: 60, allowEmpty: false }); if (t) s.save(d.id, { title: t }).catch(fail); } }, { icon: 'trash', label: '從專案拿掉', bad: true, run: async () => { try { await s.drop(d.id); app.toast('拿掉了，原本的內容還在', { action: { label: '復原', run: () => s.restore(d.id).catch(fail) } }); } catch (e) { fail(e); } } }]))); }));
    };

    // ---- 進度 ----
    const note = h('input', { 'aria-label': '寫進度', placeholder: '寫進度', maxlength: 1000, enterkeyhint: 'send', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); say(); } } });
    const say = async (pics) => { const t = note.value.trim(); if (!t && !pics) { note.focus(); return; } note.value = ''; try { await s.add('log', { parent: id, body: t, data: { t: 'note', ...(pics ? { pics } : {}) } }); } catch (e) { note.value ||= t; fail(e); } };
    const snapIn = app.run(async () => { const got = await pickPhotos({ max: 4 }); if (!got.length) return; const ids = []; for (const p of got) ids.push(await putBlob(app.room.id, p.data, p.name)); await say(ids); });
    const logs = (p) => {
      const all = s.list('log', { parent: id }), w = M.week(all, s.now()), days = M.byDay(all).slice(0, more), who = (x) => (x.author === app.me ? '我' : app.room.nameOf(x.author));
      const word = (x) => (x.data.t === 'done' ? '完成' : x.data.t === 'stone' ? '達成里程碑' : x.data.t === 'count' ? (x.data.n > 0 ? '+' : '−') + M.count(Math.abs(x.data.n)) + ' ' + (p.data.unit || '') : '');
      if (!all.length) return empty({ icon: 'trending-up', title: '還沒有進度' });
      return [(w.n > 0 || w.done > 0) && h('div.pj-week', { key: 'week' }, h('small', '這七天'), h('p', w.n > 0 ? [h('b', '+' + M.count(w.n)), h('span', p.data.unit || '')] : [h('b', String(w.done)), h('span', '張完成')], w.n > 0 && w.done > 0 && h('span.also', '完成 ' + w.done + ' 張'))),
        days.map((d) => h('section.pj-day', { key: d.k }, h('h3', time.day(d.at)), d.items.map((x) => h('div.pj-log', { key: x.id, class: x.data.t }, avatar(app.room.person(x.author), 32), h('div', h('small', h('b', { 'data-no-hans': '' }, who(x)), word(x) && h('span', { class: ['done', 'stone'].includes(x.data.t) && 'ok' }, word(x)), h('i', time.clock(x.made))), x.title && h(x.data.card && s.get(x.data.card) ? 'button.on' : 'p.on', { onclick: x.data.card && s.get(x.data.card) ? () => open(x.data.card) : undefined }, x.title), x.body && h('p', { 'data-no-hans': '' }, x.body),
          x.data.pics?.length > 0 && h('div.so-grid', { style: { '--n': Math.min(3, x.data.pics.length) } }, x.data.pics.map((b, i) => pic(() => blobURL(b), { key: b, ratio: 1, alt: '看圖片', onclick: () => app.stage.viewer(x.data.pics.map((q) => ({ src: () => blobURL(q) })), i) })))), (x.author === app.me || app.lead) && !lock() && x.data.t === 'note' && iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [{ icon: 'trash', label: '刪除', bad: true, run: () => s.drop(x.id).catch(fail) }])))))), M.byDay(all).length > more && btn('再看一些', () => { more += 40; v.redraw(); }, { small: true })];
    };

    // ---- 整頁 ----
    v.right(app.more(() => { const p = project(); return locked(app) ? [] : p.state ? [{ icon: 'undo', label: '繼續做', run: () => s.save(id, { state: '' }).catch(fail) }, { icon: 'trash', label: '刪除專案', bad: true, run: remove }] : [{ icon: 'flag', label: '里程碑', run: () => stones(app, id, fail) }, { icon: 'sliders', label: '專案設定', run: () => settings(app, id, { fail }) }, { icon: 'folder', label: '收起專案', run: () => s.save(id, { state: 'shut' }).then(() => app.toast('收起來了，內容都還在', { action: { label: '復原', run: () => s.save(id, { state: '' }).catch(fail) } }), fail) }, { icon: 'trash', label: '刪除專案', bad: true, run: remove }]; }, { share: project }));
    const remove = async () => { const p = project(), n = cardsOf(s, id).length; if (!await app.stage.confirm({ title: '刪除「' + p.title + '」？', text: n + ' 張卡片、里程碑和進度記錄會一起刪除，30 天內可以找回來。', ok: '刪除', danger: true })) return; try { await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }); } catch (e) { fail(e); } };
    const size = new ResizeObserver(() => v.el.style.setProperty('--vw', v.body.clientWidth + 'px')); size.observe(v.body); v.on(() => size.disconnect());
    const head = (p, cards) => {
      const L = M.lanes(p), mine = M.turn(p, cards, app.me), c = mine[0], w = M.whole(p, cards), d = c && M.until(c.due, s.now()), next = c && M.nextLane(c, L), free = cards.filter((x) => !x.duty && !M.done(x, L)).sort((a, b) => (a.due ?? Infinity) - (b.due ?? Infinity));
      const now = c ? h('div.pj-now', { key: 'now' }, h('small', '輪到你', mine.length > 1 && h('button', { onclick: () => { only = only === 'me' ? null : 'me'; go('board'); } }, '還有 ' + (mine.length - 1) + ' 件')), h('button.t', { onclick: () => open(c.id) }, h('span.so-clip2', { 'data-no-hans': '' }, c.title)), h('div.b', h('p', { class: M.laneOf(c, L).t }, h('i'), M.laneOf(c, L).n, d && h('span', { class: d.late && 'late' }, d.text)), next && !lock() && btn(next.end ? next.n : '移到' + next.n, app.run(() => advance(app, project(), c)), { small: true, kind: 'soft', icon: next.end ? 'check' : 'arrow-right' })))
        : cards.length && free.length && !p.state ? h('div.pj-now.calm', { key: 'now' }, h('small', '等人接手'), h('button.t', { onclick: () => open(free[0].id) }, h('span.so-clip2', { 'data-no-hans': '' }, free[0].title)), !lock() && h('div.b', h('p', { class: M.laneOf(free[0], L).t }, h('i'), M.laneOf(free[0], L).n), btn('我來', app.run(() => s.save(free[0].id, { duty: app.me }, { force: true })), { small: true, kind: 'soft', icon: 'user' })))
          : null;
      return h('div.pj-head', { key: 'head', class: at !== 'board' && 'short' }, p.state && h('p.mi-lock', icon('folder'), h('span', '專案已收起，只能看。')), segmented(TABS, at, go, { name: 'pj-tab', label: '專案' }), at === 'board' && [now, cards.length > 0 && h('div.pj-fig', { key: 'fig' }, h('p', figure(p, w)), !stonesOf(s, id).some((x) => x.due) && progress(w.part, 1)), ribbon(p, stonesOf(s, id), s.now(), { onclick: () => stones(app, id, fail) })]);
    };
    v.draw(() => {
      const p = project(); if (!p) { v.title('專案管理'); v.foot(); return empty({ icon: 'kanban', title: '這個專案已經刪掉了', action: { label: '其他專案', onclick: () => v.close(), kind: 'ghost' } }); }
      const cards = cardsOf(s, id), who = live.people(), L = M.lanes(p), goal = L.find((l) => l.id === into) || L[0]; v.el.classList.toggle('wide', at === 'board' || at === 'time');
      v.title(p.title, { sub: who.length ? (who.length > 1 ? who.length + ' 人' : app.room.nameOf(who[0].id)) + '也在看' : app.room.title });
      quick.placeholder = into ? '加進「' + goal.n + '」' : p.data.type === 'novel' ? '新增章節' : '新增卡片';
      v.foot(lock() || at === 'time' ? null : at === 'board' ? h('div.mi-quick', { key: 'q' }, p.data.type === 'pic' && iconBtn('image-plus', '用照片新增', withPics, { class: 'lead' }), quick, iconBtn('plus', '新增', add)) : at === 'docs' ? btn('新增文件', () => addDoc(app, project(), fail), { kind: 'main', key: 'doc' }) : at === 'crew' ? (app.room.direct ? null : btn('加成員', () => addCrew(app, project(), cards), { kind: 'main', key: 'crew' })) : h('div.mi-quick', { key: 'n' }, iconBtn('image-plus', '附上照片', snapIn, { class: 'lead' }), note, iconBtn('send', '送出進度', () => say())));
      return [lockBar(app), head(p, cards), at === 'board' ? board(p, cards) : at === 'time' ? timed(p, cards) : at === 'docs' ? docs() : at === 'crew' ? crew(app, p, cards, { cards: () => cardsOf(s, id), lock, open, fail }) : logs(p)];
    });
  });
}

export default {
  async open(app, item) {
    await css(import.meta.url, './project.css'); home(app); const x = item && app.store.get(item); if (!item) return;
    if (x?.kind === 'project') projectPage(app, x.id); else if (x?.kind === 'card') { projectPage(app, x.parent); cardPage(app, x.parent, x.id); }
    else if (x?.parent) { const p = app.store.get(x.parent); if (p?.kind === 'project') projectPage(app, p.id, { tab: x.kind === 'log' ? 'log' : x.kind === 'doc' ? 'docs' : 'board' }); else if (p?.kind === 'card') { projectPage(app, p.parent); cardPage(app, p.parent, p.id); } } else app.toast('這個已經刪掉了。');
  },
  brief(app) { const s = app.store, n = s.list('project', { state: '' }).reduce((a, p) => a + M.turn(p, cardsOf(s, p.id), app.me).length, 0); return n ? '輪到你 ' + n + ' 件' : ''; }
};
