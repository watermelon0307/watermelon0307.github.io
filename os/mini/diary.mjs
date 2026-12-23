// 日記本：交換日記（各寫一頁，兩邊都寫好才打開）和共同日記（一起寫在同一本）。
//
// book ：title 書名 · data.mode 'swap' 交換｜'join' 共同（開始之後不能換，伺服器擋）· state 'shelf'＝收起來
// entry：parent 哪一本 · slot 哪一天 'YYYY-MM-DD'（共同日記後面多 ~碼，一天可以好幾篇）· body 內容
//        data.sky 天氣 · data.mood 心情 · data.pics 一張照片 · state 'keep'＝寫好了、先不分享（只有交換日記；分享出去就不能收回）· data.v0 分享那時的版本，之後才算「改過」
// note ：parent 哪一頁 · body 寫在旁邊的一句話
// 對方寫好、我還沒寫（或還沒分享）的時候，伺服器只給「有這一頁」（sealed='both'；對方先不分享是 'keep'），內容、心情、照片、回覆都拿不到（20270420）。
import { h, css, icon, btn, iconBtn, empty, time, name } from '../social/kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { who, away, photo, look, still } from './memory-kit.mjs';
import { compose, create, SKY, MOOD } from './diary-write.mjs';
import { exportBook, picture } from './diary-out.mjs';
await css(import.meta.url, './diary.css');

export const dayOf = (e) => e.slot.slice(0, 10);
const isSwap = (b) => b?.data.mode === 'swap', kept = (e) => e?.state === 'keep';
const active = (app) => app.store.list('book', { where: (b) => b.state !== 'shelf' }).sort((a, b) => b.made - a.made);
const page = (app, make, o) => app.push((v) => { make(v); v.on(app.store.on(() => v.redraw())); }, null, o);
const monthOf = (key) => +key.slice(5, 7) + ' 月';

export default {
  open(app, item) {
    let x = app.store.get(item?.id || item); if (x?.kind === 'note') x = app.store.get(x.parent);
    const b = x?.kind === 'entry' ? app.store.get(x.parent) : x, on = active(app);
    if (b?.kind === 'book') return book(app, b.id, x.kind === 'entry' ? dayOf(x) : null);
    return on.length === 1 && !app.store.list('book', { state: 'shelf' }).length ? book(app, on[0].id) : shelf(app);
  }
};

/** 連續幾天：交換日記要兩個人都寫了才算一天；今天還沒寫不會斷 */
export function streak(app, b) {
  const days = new Map(); for (const e of app.store.list('entry', { parent: b.id, where: (e) => !kept(e) })) { const k = dayOf(e); if (!days.has(k)) days.set(k, new Set()); days.get(k).add(e.author); }
  const full = (k) => (days.get(k)?.size || 0) >= (isSwap(b) ? 2 : 1), d = new Date(); let n = 0;
  if (!full(time.dayKey(d))) d.setDate(d.getDate() - 1);
  while (full(time.dayKey(d))) { n++; d.setDate(d.getDate() - 1); } return n;
}

// ---------- 書架 ----------
function shelf(app, o) {
  page(app, (v) => {
    const s = app.store; v.right(app.more());
    const add = async () => { const id = await create(app); if (id) book(app, id); };
    const cover = (b) => { const all = s.list('entry', { parent: b.id }); return h('button.di-cover', { key: b.id, class: isSwap(b) ? 'swap' : 'join', onclick: () => book(app, b.id) }, h('small', isSwap(b) ? '交換日記' : '共同日記'), h('b', { 'data-no-hans': '' }, b.title), h('i.mk-num', all.length ? all.length + ' 頁' : '新的')); };
    v.draw(() => {
      v.title('日記', { sub: away(app) ? '離線' : app.room.title });
      const on = active(app), old = s.list('book', { state: 'shelf' }), off = locked(app);
      if (!on.length && !old.length) { v.foot(); return [lockBar(app), h('div.di-first', { key: 'first' }, h('div.di-open', { 'aria-hidden': 'true' }, h('i'), h('i')), h('h2', off ? '還沒有日記' : '今天過得怎麼樣'), !off && btn('開一本日記', app.run(add), { kind: 'main', icon: 'feather' }))]; }
      v.foot(!off && btn('再開一本', app.run(add), { icon: 'plus' }));
      return [lockBar(app), h('div.di-shelf', { key: 'on' }, on.map(cover)), old.length > 0 && [h('h3.di-old', { key: 'oldh' }, '收起來的'), h('div.di-shelf.old', { key: 'old' }, old.map(cover))]];
    });
  }, o);
}

// ---------- 一本 ----------
function book(app, id, start, o) {
  const s = app.store; let day = start || time.dayKey(), turn = '', count = 30;
  page(app, (v) => {
    const failed = oops(app, () => v.redraw()), B = () => s.get(id), entries = () => s.list('entry', { parent: id });
    const at = (k, p) => entries().find((e) => dayOf(e) === k && e.author === p);
    const go = (k) => { if (k === day || k > time.dayKey()) return; turn = k > day ? 'next' : 'prev'; day = k; v.redraw.now(); };
    const step = (n) => { const d = new Date(time.fromKey(day)); d.setDate(d.getDate() + n); go(time.dayKey(d)); };
    const waits = () => isSwap(B()) && entries().some((y) => dayOf(y) === day && y.sealed === 'both'), show = () => { if (still()) return; v.body.classList.add('di-reveal'); setTimeout(() => v.body.classList.remove('di-reveal'), 900); };
    const write = app.run(async () => { const was = waits(), got = await compose(app, B(), day, null); if (got && was && !kept(s.get(got))) show(); });
    const give = (x) => app.run(async () => { const was = waits(); await s.save(x.id, { state: '', data: { v0: x.ver + 1 } }); await s.sync().catch(() => {}); if (was) show(); });   // 先前留著的這一頁，現在分享
    const other = () => app.room.others[0]?.id;

    // ---------- 選單 ----------
    v.right(iconBtn('calendar', '日曆', () => calendar()), app.more(() => { const b = B(); if (!b) return []; const off = locked(app), mine = app.lead || b.author === app.me, many = s.list('book').length > 1; return [
      many && { icon: 'library', label: '所有日記本', run: () => shelf(app) },
      !off && { icon: 'plus', label: '再開一本', run: async () => { const n = await create(app); if (n) book(app, n); } },
      { icon: 'download', label: '匯出日記', run: app.run(() => exportBook(app, b)) },
      isSwap(b) && entries().some((e) => dayOf(e) === day && !e.sealed) && { icon: 'image', label: '存成圖片', run: app.run(() => picture(app, b, day)) },
      !off && mine && '-',
      !off && mine && { icon: 'pencil', label: '改名', run: async () => { const t = await app.stage.ask({ title: '日記本的名字', value: b.title, max: 30, allowEmpty: false }); if (t) await s.save(id, { title: t }).catch(failed); } },
      !off && mine && { icon: 'archive', label: b.state === 'shelf' ? '放回桌上' : '收起來', run: () => s.save(id, { state: b.state === 'shelf' ? '' : 'shelf' }).then(() => app.toast(s.get(id).state === 'shelf' ? '已收起來' : '已放回桌上'), failed) },
      !off && mine && { icon: 'trash', label: '刪除日記本', bad: true, run: async () => { const n = entries().length; if (!await app.stage.confirm({ title: '刪除「' + b.title + '」？', text: n ? (app.room.direct ? '兩個人' : '大家') + '寫的 ' + n + ' 頁都會一起刪除，30 天內可以復原。' : '這本日記還是空的。', ok: '刪除', danger: true })) return; try { await s.drop(id); shelf(app, { replace: true }); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(failed) } }); } catch (e) { failed(e); } } }].filter(Boolean); }, { share: B }));
    function calendar() {
      const now = new Date(time.fromKey(day)); let y = now.getFullYear(), m = now.getMonth(); const today = time.dayKey(), first = entries().map(dayOf).sort()[0] || today;
      const l = app.stage.sheet({ title: '日曆', body: () => { const marks = new Map(); for (const e of entries()) { const k = dayOf(e); if (!marks.has(k)) marks.set(k, [false, false]); if (e.author === app.me || !kept(e)) marks.get(k)[e.author === app.me ? 1 : 0] = true; } const move = (n) => { const d = new Date(y, m + n, 1); y = d.getFullYear(); m = d.getMonth(); l.redraw(); };
        return h('div.di-cal', h('header', iconBtn('chevron-left', '上個月', () => move(-1), { disabled: y + '-' + String(m + 1).padStart(2, '0') <= first.slice(0, 7) && y < now.getFullYear() - 1 }), h('h3', h('span.mk-num', String(y)), ' 年 ', h('span.mk-num', String(m + 1)), ' 月'), iconBtn('chevron-right', '下個月', () => move(1), { disabled: y + '-' + String(m + 1).padStart(2, '0') >= today.slice(0, 7) })),
          h('div.di-grid', ['日', '一', '二', '三', '四', '五', '六'].map((w) => h('small', { key: 'w' + w }, w)), time.monthGrid(y, m).map((c) => (c.in ? h('button', { key: c.key, disabled: c.key > today, 'aria-pressed': c.key === day, onclick: () => { l.close(); go(c.key); if (!isSwap(B())) jump(c.key); } }, h('b.mk-num', String(c.day)), dots2(marks.get(c.key))) : h('span', { key: c.key }))))); } });
    }
    const jump = (k) => { count = Math.max(count, days().indexOf(k) + 5); v.redraw.now(); v.body.querySelector('[data-day="' + k + '"]')?.scrollIntoView({ block: 'start' }); };
    const days = () => [...new Set(entries().map(dayOf))].sort().reverse();
    const dots2 = (m) => h('i.di-dots', { class: !m?.[0] && !m?.[1] && 'no', 'aria-hidden': 'true' }, h('i', { class: m?.[0] && 'on' }), h('i', { class: m?.[1] && 'on me' }));

    // ---------- 一頁紙 ----------
    const air = (e) => h('span.di-air', SKY[e.data.sky] && icon(SKY[e.data.sky][0], { 'aria-label': SKY[e.data.sky][1] }), MOOD[e.data.mood]);
    const half = (p, e) => { const me = p === app.me, label = h('span.n', name(who(app, p)));
      if (!e) { const can = me && !locked(app); return h((can ? 'button' : 'div') + '.di-half.none', { key: p, onclick: can ? write : null }, h('header', label), h('p.di-wait', me ? (day === time.dayKey() ? '今天還沒寫' : '這天沒有寫') : '還沒寫')); }
      if (e.sealed) return h('div.di-half.shut', { key: p }, h('header', label), h('div.di-seal', h('b', '寫好了')), h('p.di-hint', kept(e) ? '還沒分享' : kept(at(dayOf(e), app.me)) ? '你分享就打開' : '你寫好就打開'));
      const n = s.list('note', { parent: e.id }).length;
      return h('button.di-half', { key: p, onclick: () => read(e.id) }, h('header', label, air(e)), h('div.di-lines', e.data.pics?.[0] && photo(e.data.pics[0], { class: 'di-pic' }), h('p', { 'data-no-hans': '' }, e.body)), h('footer', kept(e) ? h('span', icon('lock', 14), '只有自己看得到') : n > 0 ? h('span', icon('message', 14), String(n)) : h('span'), h('i.mk-num', time.clock(e.made)))); };
    const week = () => { const d0 = new Date(time.fromKey(day)); d0.setDate(d0.getDate() - d0.getDay()); const today = time.dayKey(), list = entries();
      return h('div.di-week', { key: 'week', role: 'group', 'aria-label': '這一週' }, [0, 1, 2, 3, 4, 5, 6].map((i) => { const d = new Date(d0); d.setDate(d.getDate() + i); const k = time.dayKey(d), on = list.filter((e) => dayOf(e) === k); return h('button', { key: k, disabled: k > today, 'aria-pressed': k === day, 'aria-label': time.date(d), onclick: () => go(k) }, h('small', time.weekShort(d)), h('b.mk-num', String(d.getDate())), dots2([on.some((e) => e.author !== app.me && !kept(e)), on.some((e) => e.author === app.me)])); })); };
    // 左右滑換一天
    let x0 = null; const drag = { onpointerdown: (e) => { x0 = [e.clientX, e.clientY]; }, onpointerup: (e) => { if (!x0) return; const dx = e.clientX - x0[0], dy = e.clientY - x0[1]; x0 = null; if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.8) { drag.moved = Date.now(); step(dx < 0 ? 1 : -1); } }, onpointercancel: () => { x0 = null; } };
    v.body.addEventListener('click', (e) => { if (Date.now() - (drag.moved || 0) < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    const swapView = (b) => {
      const mine = at(day, app.me), direct = app.room.direct, list = entries().filter((e) => dayOf(e) === day), n = streak(app, b), d = time.fromKey(day), past = day !== time.dayKey();
      const names = direct ? [other() || list.find((e) => e.author !== app.me)?.author, app.me] : [app.me, ...list.filter((e) => e.author !== app.me).map((e) => e.author)], left = direct ? 0 : app.room.others.filter((p) => !list.some((e) => e.author === p.id)).length;
      v.foot(!locked(app) && b.state !== 'shelf' && (!mine ? btn(past ? '補寫這一天' : '寫今天', write, { kind: 'main', icon: 'feather' }) : kept(mine) ? btn('分享這一頁', give(mine), { kind: 'main', icon: 'send' }) : direct && !past && names[0] && !at(day, names[0]) && btn('提醒對方', app.run(() => app.share(b)), { icon: 'send' })));
      return [lockBar(app), week(), h('div.di-date', { key: 'date' }, h('b.mk-num', String(new Date(d).getDate())), h('span', monthOf(day), h('small', time.weekday(d))), n > 1 && h('em', '連續 ', h('i.mk-num', String(n)), ' 天')),
        h('div.di-spread', { key: day, class: [direct ? 'two' : 'many', turn], ...drag }, names.map((p) => half(p, at(day, p)))), left > 0 && h('p.di-left', { key: 'left' }, '尚有 ' + left + ' 位還沒寫')];
    };

    // ---------- 共同日記：一篇接一篇 ----------
    const joinView = (b) => {
      const all = days(), off = locked(app) || b.state === 'shelf'; v.foot(!off && btn(all.length ? '寫一篇' : '寫第一篇', app.run(async () => { day = time.dayKey(); await compose(app, b, day, null); v.body.scrollTo?.({ top: 0 }); }), { kind: 'main', icon: 'feather' }));
      if (!all.length) return [lockBar(app), h('div.di-first', { key: 'first' }, h('div.di-open.one', { 'aria-hidden': 'true' }, h('i')), h('h2', '第一頁還是空的'))];
      const by = new Map(all.map((k) => [k, []])); for (const e of entries()) by.get(dayOf(e)).push(e); let last = '';
      return [lockBar(app), h('div.di-roll', { key: 'roll' }, all.slice(0, count).map((k) => { const m = k.slice(0, 7), head = m !== last && (last = m), d = time.fromKey(k); return [head && h('h3.di-month', { key: m }, h('b.mk-num', String(+m.slice(5))), ' 月', h('small.mk-num', m.slice(0, 4))),
        h('section.di-day', { key: k, 'data-day': k }, h('header', h('b.mk-num', String(+k.slice(8))), h('small', time.weekShort(d))), h('div', by.get(k).sort((a, b) => a.made - b.made).map((e) => { const n = s.list('note', { parent: e.id }).length; return h('button.di-item', { key: e.id, onclick: () => read(e.id) }, h('p.t', { 'data-no-hans': '' }, e.body), e.data.pics?.[0] && photo(e.data.pics[0], { class: 'di-pic' }), h('footer', name(who(app, e.author)), air(e), n > 0 && h('span', icon('message', 14), String(n)))); })))]; })),
        all.length > count && btn('更早的', () => { count += 30; v.redraw(); }, { key: 'more', class: 'di-more' })];
    };
    v.draw(() => { const b = B(); v.title(b?.title || '日記', { sub: away(app) ? '離線' : app.room.title }); v.el.classList.toggle('di-fill', !!b && isSwap(b) && app.room.direct);
      if (!b) { v.foot(); return empty({ title: '這本日記已經刪除', action: { label: '所有日記本', onclick: () => shelf(app, { replace: true }) } }); }
      return isSwap(b) ? swapView(b) : joinView(b); });

    // ---------- 讀一頁：整頁，旁邊可以寫一句 ----------
    function read(eid) {
      let cur = eid, text = '';
      page(app, (r) => {
        const sayIt = async () => { const t = text.trim(); if (!t) return; text = ''; r.f?.querySelector('input') && (r.f.querySelector('input').value = ''); r.redraw(); await s.add('note', { parent: cur, body: t }).catch((e) => { text = t; oops(app, () => r.redraw())(e); r.redraw(); }); };
        const menu = (e, x) => app.stage.menu(e.currentTarget, [{ icon: 'pencil', label: '修改', run: () => compose(app, B(), dayOf(x), x) }, { icon: 'trash', label: '刪除這一頁', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除這一頁？', text: kept(x) ? '30 天內可以復原。' : isSwap(B()) ? '刪掉之後，對方這一天的內容會再蓋起來。30 天內可以復原。' : '旁邊的回覆也會一起刪除，30 天內可以復原。', ok: '刪除', danger: true })) return; try { r.close(); await s.drop(x.id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(x.id).catch(failed) } }); } catch (x2) { failed(x2); } } }]);
        const undo = (e, n) => { if (n.author !== app.me && !app.lead || locked(app)) return; app.stage.menu(e.currentTarget, [{ icon: 'trash', label: '刪除回覆', bad: true, run: () => s.drop(n.id).catch(failed) }]); };
        r.draw(() => {
          const x = s.get(cur); if (!x || x.sealed) { r.foot(); r.right(); return empty({ title: '這一頁不在了' }); }
          const d = time.fromKey(dayOf(x)), pair = isSwap(B()) && app.room.direct ? entries().filter((e) => dayOf(e) === dayOf(x) && !e.sealed).sort((a, b) => (a.author === app.me) - (b.author === app.me)) : [];
          r.title(time.date(d), { sub: time.weekday(d) }); r.right(x.author === app.me && !locked(app) && iconBtn('more', '更多', (e) => menu(e, x)));
          const full = h('input', { key: 'say', value: text, placeholder: '寫在旁邊', maxlength: 500, enterkeyhint: 'send', 'aria-label': '寫在旁邊', oninput: (e) => { text = e.currentTarget.value; feet(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); sayIt(); } } });
          const feet = () => { const b = r.f?.querySelector('.di-say > button'); if (b) b.disabled = !text.trim(); };
          r.foot(!locked(app) && (kept(x) ? btn('分享這一頁', give(x), { key: 'give', kind: 'main', icon: 'send' }) : h('div.mi-quick.di-say', { key: 'say' }, full, iconBtn('send', '送出', sayIt, { disabled: !text.trim() }))));
          const notes = s.list('note', { parent: x.id });
          return [pair.length > 1 && h('div.di-tabs', { key: 'tabs', role: 'tablist' }, pair.map((e) => h('button', { key: e.id, role: 'tab', 'aria-selected': e.id === x.id, onclick: () => { cur = e.id; r.redraw(); } }, name(who(app, e.author))))),
            h('article.di-page', { key: x.id }, h('header', pair.length < 2 ? name(who(app, x.author)) : h('span'), air(x)), x.data.pics?.[0] && photo(x.data.pics[0], { class: 'di-big', onclick: () => look(app.stage, x.data.pics) }), h('p', { 'data-no-hans': '' }, x.body), h('footer', kept(x) ? h('span', icon('lock', 14), '只有自己看得到') : x.ver > (x.data.v0 || 1) && '改過', h('i.mk-num', time.clock(x.made)))),
            notes.length > 0 && h('div.di-notes', { key: 'notes' }, notes.map((n) => h('button', { key: n.id, onclick: (e) => undo(e, n) }, h('span', { 'data-no-hans': '' }, n.body), h('small', name(who(app, n.author)), h('i.mk-num', time.clock(n.made))))))];
        });
      });
    }
  }, o);
}
