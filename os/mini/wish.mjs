// 願望牆：想一起做的事寫成短冊，掛在繩子上。想做的人蓋自己的章，大家都蓋了就是「說好了」；做到了，寫進集章帖。
//
// 給其他小程式讀（日程、記憶、足跡、週報）：
//   wish { title 想做的事, body 備註, state: ''｜'done', due 定好的時間（沒定是 null）,
//          data: { cat: 'go|eat|see|learn|buy|other', tags: ['cheap','near','rain','night'], place, url,
//                  day: '2026-12-31', time: '19:00'（沒有＝整天）, event: 共同日程的活動 id,
//                  done: '2026-12-31' 做到的那天, blob, thumb, w, h, c 照片, memory, step 另外留在共同記憶、足跡的 id } }
//   標記 want＝想做 · like＝喜歡 · say＝做到之後每個人寫的一句 { t }
import { h, icon, btn, iconBtn, textBtn, chips, paint, css, time } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { marks } from './store.mjs';
import { CATS, catOf, guess, mark, dice, size, inside, rope, ropeY, longDay } from './wish/art.mjs';
import { openWish, frozen, everyone, wants } from './wish/one.mjs';
import { book, finishNew } from './wish/book.mjs';
import { drawOne } from './wish/draw.mjs';
import { shotCss } from './album/shot.mjs';

const IDEAS = [['跨年一起看煙火', 'see'], ['學做一道菜', 'learn'], ['去沒去過的車站', 'go'], ['拼一千片的拼圖', 'other']];

/** 每條繩子掛幾張、掛在哪裡：照紙的寬度排，多出來的空隙平均分，再各自歪一點點 */
function hang(list, W, yes = () => false) {
  const pad = W >= 500 ? 34 : 20, space = W - 2 * pad, gap = 13, rows = []; let r = null, y = 0;
  for (const x of list) { const z = Object.assign({ x }, size(x, yes(x))); if (!r || r.w + gap + z.w > space) rows.push(r = { w: -gap, list: [] }); r.list.push(z); r.w += z.w + gap; }
  // 最後一條只掛一兩張會很孤單：跟上面那條分一分
  const last = rows.at(-1), prev = rows.at(-2); while (prev && last.list.length < prev.list.length - 1) { const z = prev.list.pop(); last.list.unshift(z); prev.w -= z.w + gap; last.w += z.w + gap; }
  for (const [i, row] of rows.entries()) {
    const free = space - row.w, full = i < rows.length - 1 || free < space * .3, step = full ? free / row.list.length : 9; let at = pad + (full ? step / 2 : 4); row.y = y; row.h = 0; row.list.forEach((z, k) => {
      z.left = at + (dice(z.x.id, 3) - .5) * Math.min(9, step + 2); at += z.w + gap + step; const cx = z.left + z.w / 2, top = ropeY(cx, W); z.y0 = top; z.y1 = top + 13 + dice(z.x.id, 4) * 13; z.top = z.y1 - 9; z.cx = cx; z.turn = (dice(z.x.id, 5) - .5) * 2.6; z.n = k; row.h = Math.max(row.h, z.top + z.h);
    }); y += row.h + 30;
  }
  return { rows, h: Math.max(0, y - 10) };
}

function wall(app) {
  const s = app.store, key = 'draft:wish:' + app.room.id; let tab = 'want', only = '', fresh = '';
  return app.page((v) => {
    v.title('願望牆', { sub: app.room.title }); v.el.classList.add('wish-view'); v.right(textBtn('抽一個', () => drawOne(app)), app.more(() => [{ icon: 'check', label: '記一件已經做到的', run: () => finishNew(app) }]));
    let W = 0, seen = ''; const width = () => v.body.clientWidth || app.stage.root.offsetWidth, sized = new ResizeObserver(() => { if (width() !== W) v.redraw(); }); sized.observe(v.body); v.on(() => sized.disconnect());

    // ---------- 底下那一格：想到就寫 ----------
    let cat = '', plan = null; const kind = h('button.wish-kind', { onclick: (e) => app.stage.menu(e.currentTarget, CATS.map((c) => ({ icon: c.id === now() ? 'check' : undefined, label: c.label, run: () => { cat = c.id; look(); } }))) }), now = () => cat || guess(text.value);
    const text = h('input', { value: prefs.peek(key) || '', placeholder: '想一起做什麼', 'aria-label': '想一起做什麼', maxlength: 60, enterkeyhint: 'done', autocomplete: 'off', oninput: () => { look(); prefs.set(key, text.value || null, 900); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(); } } });
    const look = () => { const c = catOf(now()); kind.className = 'wish-kind ' + c.tone; kind.setAttribute('aria-label', '分類是' + c.label + '，點一下換'); paint(kind, mark(c.id)); };
    const add = async () => {
      const t = text.value.replace(/\s+/g, ' ').trim(), c = now(); if (!t) { text.focus(); return; } const p = s.add('wish', { title: t, data: { cat: c } }); fresh = p.id; s.mark(p.id, 'want').catch(() => {});
      text.value = ''; cat = ''; prefs.set(key, null, 50); look(); tab = 'want'; only = ''; v.body.scrollTop = 0; v.redraw(); setTimeout(() => { if (fresh === p.id) fresh = ''; }, 900);
      try { await p; } catch (e) { text.value ||= t; look(); prefs.set(key, text.value, 50); app.stage.fail(e); }
    };
    const quick = h('div.mi-quick.wish-quick', kind, text, iconBtn('plus', '掛上去', add)); look();
    const foot = () => (frozen(app) ? v.foot() : tab === 'done' ? v.foot(btn('記一件已經做到的', () => finishNew(app), { block: true, icon: 'stamp' })) : v.foot(quick));

    // ---------- 牆 ----------
    const strip = (z, y) => { const c = catOf(z.x.data.cat), n = wants(app, z.x).length;
      return h('button.wish-strip', { key: z.x.id, class: [c.tone, fresh === z.x.id && 'fresh'], style: { left: z.left + 'px', top: y + z.top + 'px', width: z.w + 'px', height: z.h + 'px', '--turn': z.turn + 'deg' }, onclick: () => openWish(app, z.x.id), 'aria-label': c.label + '，' + z.x.title + (everyone(app, z.x) ? '，說好了' : '，' + n + ' 個人想') + (z.x.data.day ? '，' + longDay(z.x.data.day, z.x.data.time) : '') }, inside(app, z.x, z.t)); };
    const visible = () => { const box = v.inner.querySelector('.wish-lines'), base = box ? box.offsetTop : 120, a = v.body.scrollTop - base - 900, b = v.body.scrollTop - base + (v.body.clientHeight || 844) + 900; return plan.rows.filter((r) => r.y + r.h > a && r.y < b); };
    v.body.addEventListener('scroll', () => { if (plan && tab === 'want' && visible().map((r) => r.y).join() !== seen) v.redraw(); }, { passive: true });
    v.draw(() => {
      W = width(); foot(); const all = s.list('wish', { where: (x) => x.state !== 'done', sort: (a, b) => b.made - a.made }), done = s.list('wish', { state: 'done' }), me = (x) => !marks(x, 'want').some((m) => m.p === app.me);
      const tabs = all.length || done.length ? h('div.wish-tabs', { key: 'tabs', role: 'tablist' }, [['want', '想做的', all.length], ['done', '做到了', done.length]].map(([k, t, n]) => h('button', { key: k, role: 'tab', 'aria-selected': tab === k, onclick: () => { tab = k; v.body.scrollTop = 0; v.redraw(); } }, t, n ? h('i', n) : null))) : null;
      if (tab === 'done') { plan = null; return [tabs, book(app, W)]; }
      if (!all.length) { plan = null; return [tabs, ideas(done.length)]; }
      const mine = all.filter(me).length, yes = all.filter((x) => everyone(app, x)), next = yes.filter((x) => x.data.day >= time.dayKey(s.now())).sort((a, b) => (a.data.day + (a.data.time || '')).localeCompare(b.data.day + (b.data.time || '')))[0];
      const kinds = [['', '全部'], mine && ['me', '等我蓋章 ' + mine], yes.length && ['yes', '說好了'], ...CATS.filter((c) => all.some((x) => catOf(x.data.cat) === c)).map((c) => [c.id, c.label])].filter(Boolean); if (!kinds.some(([k]) => k === only)) only = '';
      const list = all.filter((x) => !only || (only === 'me' ? me(x) : only === 'yes' ? everyone(app, x) : catOf(x.data.cat).id === only)); plan = hang(list, W, (x) => everyone(app, x)); const rows = visible(); seen = rows.map((r) => r.y).join();
      return [tabs,
        next && h('button.wish-next', { key: 'next', onclick: () => openWish(app, next.id) }, h('span.d', longDay(next.data.day, next.data.time)), h('b.so-clip2', { 'data-no-hans': '' }, next.title), icon('chevron-right')),
        all.length > 5 && chips(kinds, only, (k) => { only = k || ''; v.body.scrollTop = 0; v.redraw(); }, { line: true, label: '看哪些', key: 'chips' }),
        h('div.wish-lines', { key: 'lines', style: { height: plan.h + 'px' } }, rows.map((r) => [h('div.ln', { key: 'l' + r.y, style: { top: r.y + 'px' } }, rope(W, r.list.map((z) => ({ x: z.cx, y0: z.y0, y1: z.y1 })))), r.list.map((z) => strip(z, r.y))]))];
    });

    // 還沒有願望：先掛幾張寫好的，點了放進底下那一格，改一改再掛
    const ideas = (had) => { const L = hang(IDEAS.map(([title, c], i) => ({ id: 'idea' + i + 'x', title, data: { cat: c }, marks: [] })), W);
      return h('div.wish-none', { key: 'none' }, h('div.wish-lines', { style: { height: L.h + 'px' } }, L.rows.map((r) => [h('div.ln', { key: 'l' + r.y, style: { top: r.y + 'px' } }, rope(W, r.list.map((z) => ({ x: z.cx, y0: z.y0, y1: z.y1 })))), r.list.map((z) => h('button.wish-strip.idea', { key: z.x.id, class: catOf(z.x.data.cat).tone, disabled: frozen(app), style: { left: z.left + 'px', top: r.y + z.top + 'px', width: z.w + 'px', height: z.h + 'px', '--turn': z.turn + 'deg' }, 'aria-label': '用這一張：' + z.x.title, onclick: () => { text.value = z.x.title; cat = z.x.data.cat; look(); prefs.set(key, text.value, 900); text.focus(); } }, h('i.hole'), mark(z.x.data.cat), h('span.wish-tall', { style: { fontSize: z.t.size + 'px' } }, z.t.lines.map((l, i) => h('span', { key: i }, l)))))])),
        h('h2', had ? '都做到了' : '還沒有願望'), h('p', had ? '再想幾件，寫好掛上來。' : '想去的、想吃的、想一起學的，寫一張掛上來。')); };
  });
}

export default {
  async open(app, item) {
    await Promise.all([shotCss(), css(import.meta.url, './wish.css')]); wall(app); if (!item) return;
    if (app.store.get(item)) openWish(app, item); else app.toast('這個願望已經不在了');
  },
  brief(app) {
    const s = app.store, open = s.list('wish', { where: (x) => x.state !== 'done' }), next = open.filter((x) => x.due && x.due > s.now() - 864e5).sort((a, b) => a.due - b.due)[0];
    return next ? time.day(next.due) + '，' + next.title : open.length ? open.length + ' 件想做的，' + open.filter((x) => everyone(app, x)).length + ' 件說好了' : '';
  }
};
