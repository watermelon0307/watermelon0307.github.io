// 共同坑單的一部作品：一個坑的剖面圖，每個人吊在自己看到的深度；我的那一個可以直接往下拉。
import { h, svg, btn, textBtn, icon, avatar, empty, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { rate, score } from '../../den/lib/bits.mjs';
import { STATES, kindName, stateName, verb } from '../../den/lib/base.mjs';

import { dayText, itemMenu, live, people, seg, toss } from './base.mjs';
import { at, depth, frame, heap, shaft } from './pit.mjs';
import { seedOf } from './poster.mjs';
import { depths, floor, land } from './library-cut.mjs';
import { askAt, editWork, planWork, skipDay } from './library-sheets.mjs';
import { flyerMenu, makeFlyer, owed, post, tell } from './library-flyer.mjs';
import { race } from './race.mjs';
import { byOne, counts, cover, planAt, putBack, readLog, rec, rhythm, saying, sessions, setMine, span, turn, unitOf } from './work.mjs';

const SKY = 172, PIT = 92, MOST = 316, ticks = (max, deep) => { const s = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000].find((n) => n / max * deep >= 34) || max, out = []; for (let n = s; n <= max; n += s) out.push(n); return out; };
/** 看完下一集。最後一集會變成看完了，可以復原 */
export async function step(app, x, to) {
  const was = rec(x, app.me), total = +x.data.total || 0; await setMine(app, x, to == null ? { s: 'done' } : { p: to });
  const fin = to == null || (total && to >= total); if (!fin) return false;
  app.toast(stateName('done', x.data.kind) + '了', { action: { label: '復原', run: () => putBack(app, x, was).catch((e) => app.stage.fail(e)) } }); return true;
}

export function openWork(app, id) {
  const s = app.store; let mode = '', whole = false;
  const fail = (e) => app.stage.fail(e), finish = async (x, to) => { if (!(await step(app, x, to))) return; const p = owed(app, s.get(id) || x)[0]; if (p) setTimeout(() => s.get(id) && tell(app, s.get(id), p), 500); };
  return app.page((v) => {
    const x0 = s.get(id); let head = x0?.title; v.title(head || '作品'); v.el.classList.add('library-top'); v.body.addEventListener('scroll', () => v.el.classList.toggle('past', v.body.scrollTop > 120), { passive: true });   // 名字在封面旁邊已經很大了，捲過去才在頂列出現
    v.right(itemMenu(app, () => { const x = s.get(id); if (!x) return []; const r = rec(x, app.me); return [
      { icon: 'pencil', label: '改作品', run: () => editWork(app, x).catch(fail) }, { icon: 'megaphone', label: '寫傳單', run: () => makeFlyer(app, x).catch(fail) }, x.data.plan && { icon: 'calendar', label: '改一起補的時間', run: () => planWork(app, x).catch(fail) },
      r.at && { icon: 'undo', label: '清掉我的紀錄', run: async () => { try { await s.mark(id, 'mine', null); app.toast('清掉了', { action: { label: '復原', run: () => putBack(app, x, r).catch(fail) } }); } catch (e) { fail(e); } } },
      { icon: 'send', label: '發到聊天', run: () => app.share(x).catch(fail) }, (x.author === app.me || app.lead) && { icon: 'trash', label: '從坑單拿掉', bad: true, run: () => toss(app, id, '拿掉了').then(() => v.close(), fail) }]; }));

    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ icon: 'library', title: '這部已經不在坑單裡了', action: { label: '回坑單', onclick: () => v.close() } });
      if (x.title !== head) v.title(head = x.title); const r = rec(x, app.me), all = depths(app, x); foot(x, r);
      const debt = r.s === 'done' ? owed(app, x)[0] : null, flyers = s.list('pitch', { where: (p) => p.data.work === id }).sort((a, b) => b.made - a.made);
      return h('div.library-work', hero(x, r, all), h('div.library-page',
        h('div.library-me', { key: 'me' }, seg(STATES.map(([k]) => [k, stateName(k, x.data.kind)]), r.s, app.run((k) => state(x, r, k)), { name: 'library-s', label: '我的狀態' }), r.s && r.s !== 'want' ? rate(r.r, (n) => setMine(app, x, { r: n }).catch(fail), { label: '我給幾顆星' }) : null),
        debt && h('button.library-debt', { key: 'debt', onclick: () => tell(app, x, debt) }, avatar(app.room.person(debt.author), 32), h('span', app.room.nameOf(debt.author) + '推你的，跟他說看完了'), icon('chevron-right')),
        x.body && h('p.library-lede', { key: 'lede', 'data-no-hans': '' }, x.body),
        counts(x) && r.s !== 'done' || x.data.plan ? plan(x, r) : null, chart(x), folk(x), flyers.length ? h('section.library-sec', { key: 'fly' }, h('header', h('h2', '傳單')), flyers.map((p) => h('div.it', { key: p.id }, post(app, p), h('button.so-ib.more', { 'aria-label': '這張傳單', onclick: (e) => app.stage.menu(e.currentTarget, flyerMenu(app, p)) }, icon('more'))))) : null));
    });
    const state = async (x, r, k) => { if (k === 'done') return finish(x, null); await setMine(app, x, { s: k }); };

    // ---------- 剖面圖 ----------
    const hero = (x, r, all) => {
      const d = x.data, total = +d.total || 0, num = counts(x), max = num ? floor(x, all) : 1, deep = num ? depth(total || max, MOST) : 128, H = SKY + deep + 48, y = (n) => at(n, max, deep), u = unitOf(x), far = Math.max(0, ...all.map((o) => o.n)), sd = seedOf(x.title), me = all.find((o) => o.p.id === app.me), rest = all.filter((o) => o !== me), show = rest.slice(0, 6), goal = d.plan ? planAt(x, time.dayKey(s.now())) : null;
      const where = (o) => (num ? (o.n ? (o.s === 'done' && !total && o.n <= 1 ? '看完' : '第 ' + o.n + ' ' + u) : '剛開始') : o.s === 'done' ? stateName('done', d.kind) : stateName(o.s, d.kind));
      // 右邊的字：照深度排，擠在一起就往下讓
      const tags = [...show.map((o) => ({ key: o.p.id, y: Math.max(38, y(o.n)) - 15, h: 34, node: () => [h('b', { 'data-no-hans': '' }, app.room.nameOf(o.p.id)), h('small', where(o))] })), ...(goal && num && r.s !== 'done' ? [{ key: 'goal', y: y(Math.min(goal, max)), h: 24, cls: 'goal', node: () => ['今天該到 ', h('b', String(goal))] }] : []), ...(me ? [{ key: 'me', y: Math.max(42, y(me.n)) - 18, h: 46, me: true }] : [])].sort((a, b) => a.y - b.y || (a.me ? -1 : 1));
      let low = me ? -4 : 6; for (const t of tags) { t.at = Math.max(t.y, low + t.h / 2); low = t.at + t.h / 2 + 4; } const spill = low - (deep + 34); if (spill > 0) { let top = deep + 34; for (const t of [...tags].reverse()) { t.at = Math.min(t.at, top - t.h / 2); top = t.at - t.h / 2 - 4; } }
      const lanes = []; for (const o of show) { const py = Math.max(38, y(o.n)); let i = 0; while (lanes.some((q) => q.i === i && Math.abs(q.y - py) < 30)) i++; lanes.push({ o, y: py, i }); }
      const dug = Math.max(num ? 42 : 0, y(far)), my = Math.max(42, y(me ? me.n : 0));
      return h('div.library-dig', { key: 'dig', class: !me && 'out', style: { height: H + 'px', '--top': SKY + 'px' } }, land(760, SKY, H),
        h('header', h('h1', { 'data-no-hans': '', class: [...x.title].length > 14 && 'long' }, x.title), h('p', { 'data-no-hans': '' }, [kindName(d.kind || 'other'), d.by, d.y].filter(Boolean).join('　'))),
        h('button.sign', { onclick: d.cover ? () => app.stage.viewer([{ src: () => blobURL(d.cover), text: x.title }]) : () => editWork(app, x).catch(fail), 'aria-label': d.cover ? '看封面' : '換封面' }, cover(x, PIT)),
        h('span.box', heap(Math.min(1, y(far) / MOST), sd % 97), shaft({ w: PIT, deep, dug, seed: sd % 89, open: num && !total }), frame(PIT, 18),
          num && h('span.rule', { 'aria-hidden': 'true' }, ticks(max, deep).map((n) => h('i', { style: { top: y(n) + 'px' } }, String(n)))),
          goal && num && r.s !== 'done' ? h('i.goal', { key: 'goal', style: { top: y(Math.min(goal, max)) + 'px' } }) : null,
          lanes.map(({ o, y: py, i }) => [h('i.rope', { key: 'r' + o.p.id, style: { left: 64 - i * 15 + 'px', height: py - 16 + 18 + 'px' } }), h('span.man', { key: 'm' + o.p.id, style: { left: 64 - i * 15 + 'px', top: py + 'px' } }, avatar(o.p, 30))]),
          svg('svg.lead', { viewBox: `0 0 20 ${deep + 60}`, width: 20, height: deep + 60, 'aria-hidden': 'true', 'data-so': '' }, tags.map((t) => svg('path', { class: t.cls || (t.me ? 'me' : ''), d: `M0 ${(t.y + 12).toFixed(1)}L20 ${(t.at + 12).toFixed(1)}` }))),
          me ? mine(x, me, my, { num, max, deep, y, u }) : h('span.man.out', { key: 'out', style: { top: '1px' } }, avatar(app.room.me, 32)),
          tags.map((t) => (t.me ? h('button.tag.me', { key: 'me', class: num && !me.n && 'zero', style: { top: t.at + 'px' }, onclick: () => (num ? askAt(app, x, (n) => finish(x, n)) : null), disabled: !num, 'aria-label': '我' + where(me) + (num ? '，改成別的數字' : '') }, num ? [h('span.n', '第', h('b', String(me.n)), u), !me.n && h('span.z', where(me))] : where(me)) : h('span.tag', { key: t.key, class: t.cls, style: { top: t.at + 'px' } }, t.node()))),
          h('span.end', { style: { top: deep + (me && num && my > deep - 14 ? 25 : 8) + 'px' } }, h('i', !num ? kindName(d.kind) : total ? total + ' ' + u : '還沒完'))),
        rest.length > 6 ? h('span.also', '還有 ' + (rest.length - 6) + ' 個人') : null);
    };
    /** 我的那條繩子：抓著頭像上下拉，放手才算數 */
    const mine = (x, me, top, { num, max, deep, y, u }) => {
      const mark = (el, n) => { const t = Math.max(42, y(n)), box = el.parentNode, tag = box.querySelector('.tag.me'); live.style(el, { top: t + 'px' }); live.style(box.querySelector('.rope.me'), { height: t + 2 + 'px' }); live.style(tag, { top: t - 18 + 'px' }); live.cls(tag, 'zero', !n); live.text(tag.querySelector('b'), n); el.__n = n; };
      const read = (el, e) => { const r = el.parentNode.getBoundingClientRect(), k = r.width / el.parentNode.offsetWidth || 1; return Math.max(0, Math.min(max, Math.round(((e.clientY - r.top) / k - el.__off) / deep * max))); };
      return [h('i.rope.me', { key: 'rme', style: { left: '26px', height: top + 2 + 'px' } }), h('button.man.me', { key: 'mme', style: { left: '26px', top: top + 'px' }, role: num ? 'slider' : undefined, 'data-no-press': '', 'aria-label': '我的進度', 'aria-valuemin': 0, 'aria-valuemax': max, 'aria-valuenow': me.n, 'aria-valuetext': '第 ' + me.n + ' ' + u, disabled: !num,
        onpointerdown: (e) => { const el = e.currentTarget, r = el.parentNode.getBoundingClientRect(), k = r.width / el.parentNode.offsetWidth || 1; el.__drag = e.pointerId; el.__from = e.clientY; el.__n = me.n; el.__off = (e.clientY - r.top) / k - y(me.n); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ } },
        onpointermove: (e) => { const el = e.currentTarget; if (el.__drag !== e.pointerId || (!el.__live && Math.abs(e.clientY - el.__from) < 4)) return; el.__live = true; el.classList.add('drag'); el.parentNode.classList.add('drag'); mark(el, read(el, e)); },
        onpointerup: (e) => { const el = e.currentTarget; if (el.__drag !== e.pointerId) return; const live = el.__live, n = el.__n; el.__drag = null; el.__live = false; el.classList.remove('drag'); el.parentNode.classList.remove('drag'); if (live && n !== me.n) finish(x, n).catch((err) => { fail(err); v.redraw(); }); else if (!live) askAt(app, x, (m) => finish(x, m)); else v.redraw(); },
        onpointercancel: (e) => { const el = e.currentTarget; el.__drag = null; el.__live = false; el.classList.remove('drag'); el.parentNode.classList.remove('drag'); v.redraw(); },
        onkeydown: (e) => { const k = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 5, PageUp: -5 }[e.key]; if (k && num) { e.preventDefault(); finish(x, Math.max(0, Math.min(max, me.n + k))).catch(fail); } else if (e.key === 'Enter' && num) { e.preventDefault(); askAt(app, x, (m) => finish(x, m)); } } }, avatar(app.room.me, 36), num && svg('svg.grip', { viewBox: '0 0 16 20', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: 'M4 7l4-4 4 4M4 13l4 4 4-4' })))];
    };

    // ---------- 一起補 ----------
    const plan = (x, r) => {
      const day = time.dayKey(s.now()), l = sessions(x); if (!x.data.plan) return app.room.people.length > 1 ? h('button.library-plan0', { key: 'plan', onclick: () => planWork(app, x).catch(fail) }, icon('calendar-plus'), h('span', h('b', '一起補'), h('small', '排好每週哪一天看幾集')), icon('chevron-right')) : null;
      const now = turn(x, app.me, day), i = Math.max(0, now ? l.findIndex((q) => q.day === now.day) : l.length - 3), cut = whole ? l : l.slice(i, i + 3), last = l[l.length - 1], who = app.room.people;
      return h('section.library-sec', { key: 'plan' }, h('header', h('h2', '一起補'), textBtn('改時間', () => planWork(app, x).catch(fail))), h('p.sub', rhythm(x) + (x.data.plan.at ? '，' + x.data.plan.at : '') + (+x.data.total && last ? '。' + time.date(time.fromKey(last.day)) + '補完' : '')),
        h('ol.library-days', cut.map((q) => { const up = who.filter((p) => { const o = rec(x, p.id); return o.s === 'done' || o.p >= q.b; }), late = q.day < day && rec(x, app.me).p < q.b && r.s !== 'done', on = now && q.day === now.day && r.s !== 'done'; return h('li', { key: q.day, class: [q.day === day && 'now', late && 'late'] }, h('button.d', { 'aria-label': dayText(q.day) + '，這次先停', onclick: (e) => app.stage.menu(e.currentTarget, [{ icon: 'x', label: '這次先停，往後延', run: () => skipDay(app, x, q.day).catch(fail) }]) }, h('b', String(+q.day.slice(8))), h('small', time.weekShort(time.fromKey(q.day)))), h('span.x', h('b', span(x, q.a, q.b)), h('small', q.day === day ? '今天' : +q.day.slice(5, 7) + ' 月')), h('span.w', { 'aria-label': up.length ? people(app, up.map((p) => p.id)) + '看了' : '' }, up.slice(0, 4).map((p) => avatar(p, 28))), on ? btn('看完了', app.run(() => finish(x, q.b)), { small: true, kind: 'soft' }) : null); })),
        l.length > 3 && textBtn(whole ? '收起來' : '全部 ' + l.length + ' 次', () => { whole = !whole; v.redraw(); }));
    };
    const chart = (x) => {
      const day = time.dayKey(s.now()), l = [app.room.me, ...app.room.others].map((p) => { const r = rec(x, p.id), log = readLog(r.h); return { p, me: p.id === app.me, name: p.id === app.me ? '我' : app.room.nameOf(p.id), log: log.length ? log : r.p ? [{ d: time.dayKey(r.at || s.now()), n: r.p }] : [] }; }).filter((q) => q.log.length); if (!l.length || (!x.data.plan && !l.some((q) => q.log.length > 1))) return null;   // 每個人都只有一筆，畫出來只是幾個點
      const ps = sessions(x).map((q) => ({ d: q.day, n: q.b })), pl = x.data.plan; return h('section.library-sec', { key: 'race' }, h('header', h('h2', '誰比較快')), race({ people: l, plan: pl ? [{ d: pl.from, n: +pl.base || 0 }, ...ps] : [], today: day, total: +x.data.total || 0, mode, onmode: (m) => { mode = m; v.redraw(); } }));
    };
    /** 其他人看到哪、給幾顆星 */
    const folk = (x) => { const l = app.room.others.map((p) => ({ p, r: rec(x, p.id) })).filter((o) => o.r.s).sort((a, b) => b.r.at - a.r.at); if (!l.length) return null; return h('section.library-sec', { key: 'folk' }, app.room.direct ? null : h('header', h('h2', '大家')), l.slice(0, 40).map(({ p, r }) => h('div.library-man2', { key: p.id }, avatar(p, 36), h('b.so-clip', { 'data-no-hans': '' }, app.room.nameOf(p.id)), h('span', saying(x, r), score(r.r)), r.at ? h('time', time.ago(r.at)) : null))); };

    const foot = (x, r) => {
      const pitchBtn = btn('推坑', () => makeFlyer(app, x).catch(fail), { icon: 'megaphone' }), seen = r.s === 'done', next = r.p + 1, u = unitOf(x);
      v.foot(app.room.people.length > 1 ? pitchBtn : null, seen ? (app.room.people.length > 1 ? null : btn('改紀錄', () => askAt(app, x, (n) => finish(x, n)))) : byOne(x) ? btn('看完第 ' + next + ' ' + u, app.run(() => finish(x, next)), { kind: 'main', icon: 'check' }) : counts(x) ? btn(verb(x.data.kind) + '到哪了', () => askAt(app, x, (n) => finish(x, n)), { kind: 'main' }) : btn(stateName('done', x.data.kind) + '了', app.run(() => finish(x, null)), { kind: 'main', icon: 'check' }));
    };
  });
}
