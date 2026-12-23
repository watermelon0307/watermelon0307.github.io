// 翻開一本日記：左右翻頁、在旁邊寫字、看完蓋章。手機一次一頁，平板攤開兩頁。
import { h, icon, btn, iconBtn, time, empty } from '../../social/kit.mjs';
import { calm, zh, called, join, say, wide, onWide, frozen } from '../keep.mjs';
import { Diary, swap } from './data.mjs';
import { W, form, paper, sheet, titlePage } from './page.mjs';
import { STAMPS, stamp, coverOf } from './look.mjs';
import { openWrite, hasDraft } from './write.mjs';
import { openBookForm, finish } from './book.mjs';
import { openPrint } from './print.mjs';
import { openMonth } from './month.mjs';

/** key：直接翻到哪一頁（一篇的編號，或某一天） */
export function openBook(app, id, key = null) {
  const d = new Diary(app), s = app.store;
  return app.page((v) => {
    let cur = null, fresh = null, was = new Set(), first = true; const book = () => s.get(id);
    v.el.classList.add('dia', 'dia-open'); v.on(onWide(() => v.redraw()));
    // 紙寬固定，整張縮放到放得下
    const scale = () => { const n = wide() ? 2 : 1, room = app.stage.root.offsetWidth - (n === 2 ? 24 : 0); return Math.min(1.3, (Math.min(room, 1100) - 24 - (n - 1) * 4) / n / W); };
    const start = (b, ps) => {
      if (key) { const x = s.get(key), hit = ps.find((p) => p.key === key || p.key === 'seal' + key || p.day === key || (x && p.xs?.some((q) => q.id === x.id))); if (hit) return hit.key; }
      const un = d.unread(b)[0]; return un ? un.id : ps.at(-1).key;
    };
    const views = (b) => { const ps = d.pages(b); return wide() ? d.spreads(b, ps) : ps.map((p) => [p]); };
    const spot = (vs) => { let i = vs.findIndex((g) => g.some((p) => p.key === cur)); if (i < 0) { i = Math.min(vs.length - 1, v.lastAt ?? vs.length - 1); cur = vs[i][0].key; } v.lastAt = i; return i; };

    // ---------- 翻頁 ----------
    let turning = 0;
    const show = (k) => { cur = k; v.redraw.now(); v.body.scrollTop = 0; };
    const flip = (n) => {
      const b = book(), vs = views(b), i = spot(vs), j = i + n; if (!vs[j] || turning) return; const next = vs[j][0].key;
      if (calm()) { show(next); return; }
      // 舊的那一面抄一份蓋在上面轉走，底下已經是新的那一面
      const box = v.body.getBoundingClientRect(), z = box.width / v.body.offsetWidth || 1, copy = (cls) => { const el = v.inner.querySelector('.dia-spread'), at = (el.getBoundingClientRect().top - box.top) / z, c = el.cloneNode(true); c.inert = true; return h('div', { class: cls }, h('div', { style: { top: at + 'px' } }, c)); };
      const two = wide(), leaf = copy('leaf'), rest = copy('rest'); show(next); const land = copy(two ? 'land' : 'leaf');
      const layer = h('div.dia-flip', { class: [two && 'two', n > 0 ? 'on' : 'back'], 'aria-hidden': 'true', style: { top: v.body.offsetTop + 'px', height: v.body.offsetHeight + 'px', '--k': scale() } }, two ? [rest, leaf, land] : n > 0 ? leaf : [rest, land]);
      v.el.append(layer); turning = 1; setTimeout(() => { layer.remove(); turning = 0; }, two ? 400 : 350);
    };
    v.on(() => { turning = 0; });
    let t0 = null; const touch = (e) => { t0 = e.touches.length === 1 && e.touches[0].clientX > 24 ? { x: e.touches[0].clientX, y: e.touches[0].clientY, at: performance.now() } : null; };
    const lift = (e) => { if (!t0) return; const q = e.changedTouches[0], dx = q.clientX - t0.x, dy = q.clientY - t0.y; if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.8 && performance.now() - t0.at < 700 && !String(getSelection() || '')) flip(dx < 0 ? 1 : -1); t0 = null; };
    v.body.addEventListener('touchstart', touch, { passive: true }); v.body.addEventListener('touchend', lift, { passive: true });
    v.el.addEventListener('keydown', (e) => { if (e.target.closest('input,textarea') || app.stage.layers.length) return; if (e.key === 'ArrowRight') flip(1); else if (e.key === 'ArrowLeft') flip(-1); });

    // ---------- 做事 ----------
    const write = (o = {}) => openWrite(app, book(), { ...o, done: (x) => { const b = book(), got = swap(b) && !o.entry && d.onDay(b, x.slot).find((q) => q.author !== app.me && !q.sealed); if (got) was.add(got.id); cur = (got || x).id; v.redraw(); v.body.scrollTop = 0; } });
    const note = async (x, at, old) => {
      const t = await app.stage.ask({ title: old ? '改一下旁邊的字' : '寫在旁邊', value: old?.text || '', multi: true, max: 200, ok: '寫上去', placeholder: '一句就好', label: '旁邊的字' }); if (t == null || (!old && !t)) return;
      try { await (old ? d.setNote(book(), old, t) : d.addNote(book(), x, at, t)); } catch (e) { app.stage.fail(e); }
    };
    const press = async (x) => {
      const l = app.stage.sheet({ title: '蓋哪一個章', body: h('div.dia.dia-pick', Object.entries(STAMPS).map(([k, t]) => h('button', { key: k, 'aria-label': t, onclick: () => l.close(k) }, stamp(k, app.me, { size: 84 })))) }), k = await l.done; if (!k) return;
      fresh = { id: x.id, who: app.me }; try { await s.mark(x.id, 'seen', k); } catch (e) { app.stage.fail(e); } setTimeout(() => { fresh = null; }, 600);
    };
    const nudge = app.run(async () => { const b = book(), who = d.turn(b).who; await app.share(b, say`「${b.title || '交換日記'}」輪到${app.room.nameOf(who)}了`.slice(0, 60)); });
    const skip = app.run(async () => { const b = book(); if (!await app.stage.confirm({ title: '這次先跳過？', text: '本子會直接交給下一個人。', ok: '跳過' })) return; const x = await s.add('entry', { parent: b.id, body: '', pos: (d.sorted(b).at(-1)?.pos || 0) + 1, data: { skip: true } }); app.toast(say`交給${called(app, d.turn(book()).who)}了`, { action: { label: '復原', run: () => s.drop(x.id).catch((e) => app.stage.fail(e)) } }); });
    const dropPage = async (x) => { try { await s.drop(x.id); app.toast('撕掉這一頁了', { action: { label: '復原', run: () => s.restore(x.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } };
    const menu = (e) => {
      const b = book(), vs = views(b), here = vs[spot(vs)].filter((p) => p.t === 'entry'), my = here.find((p) => p.x.author === app.me)?.x, other = here.find((p) => p.x.author !== app.me)?.x, free = !frozen(app), boss = free && (s.lead || b.author === app.me), full = b.state === 'full', wrong = (x) => app.stage.fail(x);
      const burn = async () => { if (!await app.stage.confirm({ title: '丟掉整本？', text: '裡面每個人寫的都會一起不見。', ok: '丟掉', danger: true })) return; v.close(); try { await s.drop(b.id); app.toast('丟掉了', { action: { label: '復原', run: () => s.restore(b.id).catch(wrong) } }); } catch (x) { wrong(x); } };
      app.stage.menu(e.currentTarget, [
        my && free && { icon: 'pencil', label: '改我這一頁', run: () => write({ entry: my }) }, other && free && { icon: 'message', label: '在旁邊寫字', run: () => note(other, 99) },
        here.length > 0 && { icon: 'image', label: '這一頁存成圖片', run: () => openPrint(app, d, b, here.map((p) => p.x.id)) }, d.entries(b).some((x) => !x.sealed && !x.data.skip) && { icon: 'file-text', label: '印成 PDF', run: () => openPrint(app, d, b) },
        !swap(b) && !full && d.mine(b) && d.turn(b).who === app.me && { icon: 'forward', label: '這次先跳過', run: skip },
        boss && { icon: 'palette', label: '封面和內頁', run: () => openBookForm(app, d, b) }, boss && { icon: full ? 'book-open' : 'archive', label: full ? '再接著寫' : '這本寫完了', run: () => finish(app, b) },
        { icon: 'send', label: '發到聊天', run: () => app.share(b).catch(wrong) }, my && free && { icon: 'trash', label: '撕掉我這一頁', bad: true, run: () => dropPage(my) }, boss && { icon: 'trash', label: '丟掉整本', bad: true, run: burn }]);
    };

    // ---------- 最後面那張空白頁 ----------
    const blank = (b, p, o) => {
      const mine = d.mine(b), kept = mine && hasDraft(b), pen = btn(kept ? '接著寫' : '寫這一頁', () => write(), { kind: 'main', icon: 'pen' }), head = form(p.day, 'song', null, null);
      if (swap(b)) return paper(b.data.paper, { ...o, key: 'now', class: 'blank' }, head, h('div.say', h('h2', mine ? '今天還沒寫' : '今天還是空白的'), h('p', mine ? '各寫各的，都寫好才會一起打開。' : say`這一本是${join(d.crew(b).map((i) => called(app, i)), 4)}在寫的。`), mine && pen));
      const t = d.turn(b), my = t.who === app.me && mine, days = -time.dayGap(t.since, s.now()), from = t.from && t.from !== app.me ? called(app, t.from) : '', when = days <= 0 ? '今天' : days === 1 ? '昨天' : days + ' 天前';
      return paper(b.data.paper, { ...o, key: 'now', class: 'blank' }, head, h('div.say', h('h2', { 'data-no-hans': '' }, my ? '輪到你了' : say`本子在${called(app, t.who)}那裡`),
        h('p', t.skipped ? say`${called(app, t.from)}這次先跳過。` : !t.from ? (my ? '第一頁，隨便寫點什麼。' : '等第一頁。') : my ? (from ? say`${from}${when}交給你的。` : say`${when}寫完的。`) : say`${when}交過去的。`),
        my ? pen : mine ? h('div.do', btn('提醒一聲', nudge, { kind: 'soft', icon: 'bell' }), t.late && btn('先換我寫', () => write(), { kind: 'text' })) : null));
    };
    const shut = (b, p, o) => {
      const names = join(p.xs.map((x) => called(app, x.author)), 4), mine = d.mine(b), today = p.day === d.today();
      return paper(b.data.paper, { ...o, key: p.key, class: 'shut' }, form(p.day, 'song', null, null), h('i.band', h('span', '封')), h('div.say', h('h2', { 'data-no-hans': '' }, say`${names}寫好了`), h('p', mine ? '寫下你的' + (today ? '今天' : '這一天') + '，就能一起打開。' : '只有一起寫的人看得到。'), mine && btn(hasDraft(b, p.day) ? '接著寫' : today ? '寫今天的' : '補寫這一天', () => write({ day: p.day }), { kind: 'main', icon: 'pen' })));
    };
    v.draw(() => {
      const b = book(); if (!b) { v.foot(); v.right(); v.title('交換日記'); return empty({ icon: 'book-open', title: '這一本已經不在了', action: { label: '回到書架', onclick: () => v.close(), kind: 'ghost' } }); }
      const vs = views(b); if (first) { cur = start(b, vs.flat()); first = false; } const i = spot(vs), group = vs[i], flat = vs.flat().filter((p) => p.t === 'entry');
      v.title(b.title || '交換日記'); v.right(iconBtn('calendar', '看哪幾天有寫', () => openMonth(app, d, b, { go: (k) => show(k), write })), iconBtn('more', '更多', menu));
      const leaf = (p) => {
        const o = { no: p.t === 'entry' ? flat.indexOf(p) + 1 : 0 }; if (p.t === 'title') return titlePage(app, d, b, o); if (p.t === 'now') return blank(b, p, o);
        if (p.t === 'seal') { for (const x of p.xs) was.add(x.id); return shut(b, p, o); }
        const open = was.has(p.x.id); if (open) setTimeout(() => was.delete(p.x.id), 700); if (p.x.author !== app.me) d.readTo(b, p.x);
        const can = !frozen(app) && p.x.author !== app.me && (!swap(b) || d.wrote(b, p.x.slot));
        return sheet(app, d, b, p.x, { ...o, class: open && 'opening', fresh: fresh?.id === p.x.id && fresh.who, tap: can ? (at) => note(p.x, at) : null, pen: frozen(app) ? null : (n) => note(p.x, n.at, n), press: can ? () => press(p.x) : null });
      };
      const left = swap(b) && group.some((p) => p.t === 'entry' && p.x.author === app.me && p.day >= time.dayKey(s.now() - 864e5)) ? d.crew(b).filter((w) => !d.wrote(b, group[0].day, w)) : [], later = left.length ? say`等${join(left.map((w) => called(app, w)), 3)}寫好，就會一起打開。` : '';
      const last = vs.length - 1, p0 = group.find((p) => p.t === 'entry'), two = wide(), alone = two && group.length === 1;
      v.foot(h('nav.dia-nav', { key: 'nav' }, h('button.so-ib', { 'aria-label': '上一頁', disabled: i === 0, onclick: () => flip(-1) }, icon('chevron-left', 24)),
        h('button.mid', { onclick: () => openMonth(app, d, b, { go: (k) => show(k), write }), 'aria-label': '翻到哪一頁' }, h('b.so-num', { class: p0 && 'lat' }, p0 ? group.filter((p) => p.t === 'entry').map((p) => flat.indexOf(p) + 1).join('–') + ' / ' + flat.length : group[0].t === 'title' ? '扉頁' : group[0].t === 'seal' ? '還封著' : swap(b) ? '還沒寫' : zh(flat.length + 1).length < 4 ? '第' + zh(flat.length + 1) + '頁' : '下一頁'), h('small', group[0].day ? time.day(time.fromKey(group[0].day)) : say`${flat.length ? '一共 ' + flat.length + ' 頁' : '還沒開始寫'}`)),
        i < last ? h('button.so-ib', { 'aria-label': '下一頁', onclick: () => flip(1) }, icon('chevron-right', 24)) : h('span.so-ib')));
      const facing = !alone ? null : group[0].t === 'title' ? paper('plain', { key: 'lining', class: 'lining c-' + coverOf(b.data.cover) }) : paper(b.data.paper, { key: 'facing', class: 'blank facing' }, later && h('div.say', h('p', later)));
      return h('div.dia-desk', { style: { '--k': scale() } }, h('div.dia-spread', { key: 'spread', class: two && 'two' }, group[0].t === 'title' && facing, group.map(leaf), group[0].t !== 'title' && facing), later && !facing ? h('p.dia-wait', later) : null);
    });
  });
}
