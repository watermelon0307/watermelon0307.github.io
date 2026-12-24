// 一本書的那一頁。上面是扉頁和書口：抓著自己的書籤帶左右拉，就是翻到第幾頁；下面是進度、借閱卡、筆記。
// 還沒讀到的筆記只說有幾則、在第幾頁，讀到那裡自己會打開。
import { h, icon, btn, textBtn, avatar, empty, time } from '../../social/kit.mjs';
import { score } from '../../den/lib/bits.mjs';
import { blobURL } from '../../social/media.mjs';
import { prefs } from '../../social/net.mjs';
import { itemMenu, live, pages, people, seg, toss } from './base.mjs';
import { dye, shade } from './binding.mjs';
import { edge } from './edge.mjs';
import { seal, stamp } from './ink.mjs';
import { seedOf } from './poster.mjs';
import { inkOf, readers, scale, slip } from './books-desk.mjs';
import { askPage, editBook, finish, planBook } from './books-sheets.mjs';
import { noteRow, openNote, writeNote } from './books-notes.mjs';
import { notesOf } from './notes.mjs';
import { ALL, WHOLE, chapter, cover, facts, pageText, pct, perDay, rawPage, rec, rhythm, setPage, slips, steps, target, toc, today, total, undoPage, wants } from './book.mjs';

/** 存我讀到哪，順便說打開了幾則筆記；讀完就接著打分數。ui：{ stamped 蓋章的動畫, notes 捲到筆記 } */
export async function turn(app, x, o, ui = {}) {
  const f = notesOf(app), was = rawPage(x, app.me), r0 = rec(x, app.me), r = await setPage(app, x, o); await f.moved(); const now = app.store.get(x.id) || x;
  if (r.s === 'done' && r0.s !== 'done') { ui.stamped?.(); await finish(app, now); return; }
  const got = r.see > r0.see ? f.between(now, r0.see, r.see) : { n: 0 }, undo = { label: '復原', run: () => undoPage(app, x, was).then(() => f.moved()).catch((e) => app.stage.fail(e)) };
  app.toast(got.n ? '讀到' + pageText(x, r.n) + '，打開了 ' + got.n + ' 則筆記' : r.n < r0.n ? '改成' + pageText(x, r.n) : '讀到' + pageText(x, r.n), { action: got.n ? { label: '去看', run: () => (got.n === 1 ? openNote(app, got.first.id) : ui.notes ? ui.notes() : openBook(app, x.id)) } : undo });
}

export function openBook(app, id) {
  const s = app.store, f = notesOf(app), more = pages(24), seenKey = 'books.seen.' + app.room.id; let kind = '', whole = false, first = false, tail = false, head = '', last = 0;
  return app.page((v) => {
    const fail = (e) => app.stage.fail(e), x0 = s.get(id); v.title(head = x0?.title || '書'); v.el.classList.add('books-top'); v.body.addEventListener('scroll', () => v.el.classList.toggle('past', v.body.scrollTop > 250), { passive: true });
    last = (prefs.peek(seenKey) || {})[id] || 0; prefs.set(seenKey, { ...(prefs.peek(seenKey) || {}), [id]: s.now() }, 800); f.look(id); v.on(f.on(() => v.redraw())); v.on(() => f.look(null));
    const ui = { stamped: () => v.el.classList.add('stamped'), notes: () => v.el.querySelector('.books-notes')?.scrollIntoView({ block: 'start' }) }, put = (o) => turn(app, s.get(id), o, ui).catch((e) => { fail(e); v.redraw(); }), ask = (start) => askPage(app, s.get(id), put, start), note = async () => { const n = await writeNote(app, s.get(id)); if (n) app.toast('寫好了', { action: { label: '發到聊天', run: () => { const x = s.get(id), k = s.get(n); return k && app.share(k, '《' + x.title + '》的筆記').catch(fail); } } }); };
    v.right(itemMenu(app, () => { const x = s.get(id); if (!x) return []; const r = rec(x, app.me); return [
      { icon: 'pencil', label: '改書的資料', run: () => editBook(app, x).catch(fail) }, { icon: 'calendar', label: x.data.goal ? '改進度' : '排進度', run: () => planBook(app, x).catch(fail) },
      r.s === 'done' && { icon: 'star', label: r.r ? '改分數' : '打分數', run: () => finish(app, s.get(id)) }, r.s === 'done' && { icon: 'repeat', label: '重讀一次', run: () => put({ n: 0 }) },
      r.s === 'doing' && { icon: 'pause', label: '先停在這裡', run: () => setPage(app, x, { off: true }).then(() => app.toast('先停著，書籤還夾在那裡')).catch(fail) },
      ['doing', 'off'].includes(r.s) && { icon: r.see >= ALL ? 'lock' : 'lock-open', label: r.see >= ALL ? '照我讀到哪打開筆記' : '全部的筆記都打開', run: () => gate(x, r) },
      ['doing', 'off', 'done'].includes(r.s) && { icon: 'undo', label: '清掉我的紀錄', run: () => { const was = rawPage(x, app.me); return s.mark(id, 'page', null).then(() => { app.toast('清掉了', { action: { label: '復原', run: () => undoPage(app, x, was).catch(fail) } }); return f.moved(); }).catch(fail); } },
      { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) }, (x.author === app.me || app.lead) && { icon: 'trash', label: '從書單拿掉', bad: true, run: () => toss(app, id, '拿掉了').then(() => v.close(), fail) }].filter(Boolean); }));
    /** 不想等的人可以自己全部打開；之後也能收回去 */
    const gate = async (x, r) => { if (r.see < ALL) { const n = f.of(x).shut.length, ok = await app.stage.confirm({ title: '全部打開？', text: '會看到後面' + (n ? ' ' + n + ' 則' : '的') + '筆記，可能寫到結局。', ok: '打開' }); if (!ok) return; } await setPage(app, x, { see: r.see >= ALL ? 'page' : 'all' }).catch(fail); await f.moved(); v.redraw(); };

    v.draw(() => {
      const x = s.get(id); if (!x) { v.foot(null); return empty({ icon: 'book', title: '這本書已經不在書單裡了', action: { label: '回書單', onclick: () => v.close() } }); } if (x.title !== head) v.title(head = x.title);
      const c = dye(x), r = rec(x, app.me), T = total(x), day = today(app), l = readers(app, x, 6), goal = target(x, day), on = ['doing', 'off'].includes(r.s), o = f.of(x); foot(x, r);
      return h('div.books-page', { style: { '--cloth': c.cloth, '--deep': c.deep, '--end': c.end, '--night': shade(c.cloth, .42) } },
        h('header.books-title', { key: 'title' }, h('button.cv', { 'aria-label': x.data.pic ? '看封面' : '換一種書封', onclick: x.data.pic ? () => app.stage.viewer([{ src: () => blobURL(x.data.pic), text: x.title }]) : app.run(() => s.save(id, { data: { art: (+x.data.art || 0) + 1 } }, { force: true })) }, cover(x)), h('h1', { 'data-no-hans': '', class: [...x.title].length > 12 && 'long' }, x.title), h('p', { 'data-no-hans': '' }, facts(x.data).join('　')),
          r.s === 'done' ? h('span.books-stamp', { style: { '--mo': inkOf(app, app.me) }, 'aria-label': '我 ' + time.date(time.fromKey(r.d)) + ' 讀完' }, seal('讀完', r.d.replaceAll('-', '.'), seedOf(x.id + app.me), 92)) : null),
        h('div.books-block', { key: 'block' }, edge(app, x, { h: 66, gap: 14, most: scale(x, l), goal: goal && l.some((q) => q.n < T) ? goal : 0, heads: toc(x).filter((q) => q.n > 1).map((q) => q.n), flags: o.roots.filter((n) => n.pos > 0 && n.pos < WHOLE).map((n) => ({ n: n.pos, kind: n.author === app.me ? 'me' : '', shut: !f.can(n, x) })), ribbons: l.map((q) => (q.me && r.s !== 'done' ? { ...q, node: (at) => mark(x, r, at, scale(x, l)) } : q)) })),
        pace(x, r, day, goal, T, on), log(x), notes(x, r, o), folk(x));
    });

    /** 我的書籤帶：抓著左右拉。拉得很遠就先確認頁碼，免得手滑把後面的筆記都打開 */
    const mark = (x, r, at, most) => {
      const read = (el, e) => { const b = el.parentNode.getBoundingClientRect(); return Math.max(0, Math.min(most, Math.round((e.clientX - el.__off - b.left) / b.width * most))); };
      const show = (el, n) => { const p = el.parentNode.querySelector('path.me'), k = (n / most * 100).toFixed(2); live.style(el, { left: k + '%' }); live.text(el.querySelector('b'), pct(x) ? n + '%' : n); if (p) live.attr(p, 'd', `M${k} 0C${k} 45 ${k} 42 ${k} 100`); el.__n = n; };
      const end = (el) => { el.__drag = null; el.__live = false; el.classList.remove('drag'); }, save = (n) => (Math.abs(n - r.n) > Math.max(40, most * .16) ? (ask(r.of ? Math.round(n / total(x) * r.of) : n), v.redraw()) : put({ n: r.of ? Math.round(n / total(x) * r.of) : n }));
      return h('button.who.me', { key: 'me', style: { left: at.toFixed(2) + '%' }, role: 'slider', 'data-no-press': '', 'aria-label': '我讀到哪', 'aria-valuemin': 0, 'aria-valuemax': Math.round(most), 'aria-valuenow': r.n, 'aria-valuetext': pageText(x, r.n),
        onpointerdown: (e) => { const el = e.currentTarget, b = el.parentNode.getBoundingClientRect(); el.__drag = e.pointerId; el.__from = e.clientX; el.__n = r.n; el.__off = e.clientX - (b.left + r.n / most * b.width); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } },
        onpointermove: (e) => { const el = e.currentTarget; if (el.__drag !== e.pointerId || (!el.__live && Math.abs(e.clientX - el.__from) < 4)) return; el.__live = true; el.classList.add('drag'); show(el, read(el, e)); },
        onpointerup: (e) => { const el = e.currentTarget; if (el.__drag !== e.pointerId) return; const live = el.__live, n = el.__n; end(el); if (!live) ask(); else if (n !== r.n) save(n); else v.redraw(); },
        onpointercancel: (e) => { end(e.currentTarget); v.redraw(); },
        onkeydown: (e) => { const k = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1, PageUp: 10, PageDown: -10 }[e.key]; if (k) { e.preventDefault(); put({ n: Math.max(0, (r.of ? r.me : r.n) + k) }); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); ask(); } } }, avatar(app.room.me, 38), h('b', pct(x) ? r.n + '%' : String(r.n)));
    };

    /** 進度：到哪一天讀完、今天該到哪、下一次聊到哪 */
    const pace = (x, r, day, goal, T, on) => {
      if (!x.data.goal || !T) return r.s === 'done' || !T && !on ? null : h('button.books-plan0', { key: 'pace', onclick: () => planBook(app, x).catch(fail) }, icon('calendar-plus'), h('span', h('b', '排進度'), h('small', '哪天讀完，每週讀到哪裡')), icon('chevron-right'));
      const l = steps(x), next = l.find((q) => q.d >= day), each = perDay(x, r.n, day), late = x.data.goal < day, ahead = goal == null ? 0 : r.n - goal, gap = next ? time.dayGap(time.fromKey(next.d), s.now()) : 0;
      return h('button.books-pace', { key: 'pace', onclick: () => planBook(app, x).catch(fail), 'aria-label': '改進度' }, next ? h('span.d', h('i', stamp(+next.d.slice(5, 7) + '.' + next.d.slice(8), { size: 20, seed: seedOf(next.d) })), h('small', '週' + '日一二三四五六'[new Date(Date.parse(next.d)).getUTCDay()] + (rhythm(x) && next.n < T && x.data.at ? ' ' + x.data.at : ''))) : null,
        h('span.t', h('b', late ? '本來說 ' + time.date(time.fromKey(x.data.goal)) + '讀完' : next.n >= T ? '全部讀完' : '讀到' + pageText(x, next.n)), !late && next.t && next.n < T ? h('small.so-clip', { 'data-no-hans': '' }, next.t) : null, h('small', r.s === 'done' ? '你讀完了' : late ? '點這裡換一天' : !on ? (gap > 0 ? '還有 ' + gap + ' 天' : '就是今天') : [ahead >= 0 ? (ahead > (pct(x) ? 1 : 8) ? '比進度快 ' + ahead + (pct(x) ? '%' : ' 頁') : '剛好跟上') : '慢了 ' + -ahead + (pct(x) ? '%' : ' 頁'), each ? '一天 ' + each + (pct(x) ? '%' : ' 頁') + '就來得及' : ''].filter(Boolean).join('，'))), icon('chevron-right'));
    };
    /** 借閱卡 */
    const log = (x) => { const l = slips(x); if (!l.length) return null; const cut = whole ? l.slice(0, 120) : l.slice(0, 4); return h('section.books-sec', { key: 'log' }, h('header', h('h2', '借閱卡'), l.length > 4 ? textBtn(whole ? '收起來' : '全部 ' + l.length + ' 筆', () => { whole = !whole; v.redraw(); }) : null), h('div.books-card.wide', h('span.hd', h('i', '日期'), h('i', '讀到'), h('i', '誰')), cut.map((q, i) => slip(app, x, q, i)))); };

    /** 筆記：先說後面還有幾則封著，再從我讀到的地方往回排 */
    const notes = (x, r, o) => {
      const l = o.open.filter((n) => !kind || (f.text(n)?.data?.t || '') === kind).sort((a, b) => (first ? 1 : -1) * (a.pos - b.pos) || b.made - a.made), list = more.cut(l), withToc = toc(x).length > 0; let was = null;
      const who = [...new Set(o.shut.map((n) => n.author))]; return h('section.books-sec.books-notes', { key: 'notes' }, h('header', h('h2', '筆記'), o.open.length > 3 ? textBtn(first ? '從後面看' : '從頭看', () => { first = !first; more.reset(); v.redraw(); }) : null),
        o.open.length > 5 ? seg([['', '全部'], ['quote', '畫線'], ['talk', '想說的']], kind, (k) => { kind = k; more.reset(); v.redraw(); }, { name: 'books-k', label: '哪一種筆記' }) : null,
        o.shut.length ? h('div.books-ahead', { key: 'ahead' }, h('span.f', who.slice(0, 3).map((p) => avatar(app.room.person(p), 30))), h('p', h('b', '後面還有 ' + o.shut.length + ' 則'), h('small', o.near ? '讀到' + pageText(x, o.near, '會打開') + (o.shut.length - o.whole > 1 ? '第一則' : '') : '讀完就會打開')), textBtn('先打開', () => gate(x, r))) : null,
        list.map((n) => { const c = withToc && n.pos > 0 && n.pos < WHOLE ? chapter(x, n.pos) : null, cap = withToc && (c?.t || '') !== was ? (was = c?.t || '', c ? h('h3', { key: 'c' + c.n, 'data-no-hans': '' }, c.t) : null) : null; return [cap, noteRow(app, x, n, { open: (k) => openNote(app, k.id), fresh: n.author !== app.me && n.made > last })]; }), more.tail(l, v.redraw),
        !o.roots.length ? h('div.books-none', h('p', '讀到哪一句停下來，就畫在這裡。'), btn('畫第一條線', app.run(note), { small: true, icon: 'pencil' })) : !l.length && kind ? h('p.so-note', kind === 'quote' ? '還沒有人畫線。' : '還沒有人說話。') : null);
    };
    /** 大家：讀到哪、幾顆星、說了什麼 */
    const folk = (x) => {
      const l = app.room.people.map((p) => ({ p, r: rec(x, p.id) })).filter((q) => q.r.s && q.r.s !== 'want').sort((a, b) => b.r.n - a.r.n), w = wants(x), all = tail ? l : l.slice(0, 12); if (!l.some((q) => q.r.s === 'done' || !app.room.direct) && !w.length) return null;
      return h('section.books-sec', { key: 'folk' }, h('header', h('h2', app.room.direct ? '我們' : '大家')), all.map(({ p, r }) => h('div.books-man', { key: p.id }, avatar(p, 36), h('span', h('b.so-clip', { 'data-no-hans': '' }, p.id === app.me ? '我' : app.room.nameOf(p.id)), h('small', r.s === 'done' ? time.date(time.fromKey(r.d)) + '讀完' : r.s === 'off' ? '停在' + pageText(x, r.n) : '讀到' + pageText(x, r.n), r.r ? score(r.r) : null), r.say && h('q', { 'data-no-hans': '' }, r.say)))), l.length > all.length ? textBtn('全部 ' + l.length + ' 個人', () => { tail = true; v.redraw(); }) : null, w.length ? h('p.books-wish', people(app, w.slice(0, 8)) + (w.length > 8 ? '等 ' + w.length + ' 個人' : '') + '想讀') : null);
    };
    const foot = (x, r) => {
      const on = r.s === 'doing' || r.s === 'off'; if (r.s === 'done') return v.foot(btn('寫筆記', app.run(note), { icon: 'pencil', kind: r.r ? 'main' : undefined }), r.r ? null : btn('打分數', () => finish(app, s.get(id)), { kind: 'main', icon: 'star' }));
      if (on) return v.foot(btn('寫筆記', app.run(note), { icon: 'pencil' }), btn(r.s === 'off' ? '接著讀' : '記頁數', () => ask(), { kind: 'main', icon: 'bookmark' }));
      return v.foot(btn(r.want ? '想讀' : '我也想讀', () => s.mark(id, 'want', r.want ? null : true).catch(fail), { icon: r.want ? 'check' : 'plus' }), btn('開始讀', app.run(async () => { await setPage(app, x, { n: 0 }); if (!x.data.from) await s.save(id, { data: { from: today(app) } }, { force: true }).catch(() => {}); ask(); }), { kind: 'main', icon: 'book-open' }));
    };
  });
}
