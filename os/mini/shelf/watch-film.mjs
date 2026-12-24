// 觀影清單：一部片子的那一頁。上面是場刊的內頁，看完之後是一張票：每個人的分數剪在 1 到 10 上，我剪了才看得到別人的。
import { h, icon, btn, iconBtn, textBtn, avatar, area, empty, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { marks, myMark } from '../store.mjs';
import { bill, paper } from './bill.mjs';
import { dayText, draft, itemMenu, keeper, pages, people, toss } from './base.mjs';
import { days, iSaw, mean, one, reviewId, sawOn, seenBy, wants } from './film.mjs';
import { editFilm, planFilm, sawFilm, today } from './watch-sheets.mjs';
import { NAMES, SHAPES, punch, setShape, shapeOf, strip } from './punch.mjs';

/** 這部片子的評分：mine 我的；others 看過的其他人，一人一筆（還沒打的 r 是 null） */
export function scores(app, x) {
  const all = app.store.list('review', { parent: x.id }), by = new Map(all.map((r) => [r.author, r])), mine = by.get(app.me) || null, seen = new Set([...seenBy(x), ...all.map((r) => r.author)]); seen.delete(app.me);
  const others = [...seen].map((p) => ({ p, r: by.get(p) || null })).sort((a, b) => !!b.r - !!a.r || (b.r?.data.r || 0) - (a.r?.data.r || 0)), open = [mine, ...others.map((o) => o.r)].filter((r) => r && !r.sealed && r.data.r);
  return { mine, others, open, n: all.filter((r) => r.sealed || r.data.r).length, mean: mean(open) };
}

/** 分數：剪過的洞和數字。我沒看過的，別人的只有洞、沒有數字 */
export function verdict(app, x) {
  const k = scores(app, x), many = k.open.length > 3; if (iSaw(x) && !k.mine) return h('em', k.n ? (k.n > 1 ? k.n + ' 個人' : app.room.nameOf(k.others.find((o) => o.r)?.p)) + '剪好了，等你' : '還沒剪票'); if (!k.n) return h('em', '看過了');
  const hole = (p, r, key) => h('i', { key, class: !r && 'shut', 'aria-label': (p === app.me ? '我' : app.room.nameOf(p)) + (r ? ' ' + r.data.r + ' 分' : '剪好了，還蓋著') }, punch(r?.data.s || shapeOf(app.room, p), 13), r ? String(r.data.r) : null);
  return many ? h('i', h('b', one(k.mean)), k.open.length + ' 個人剪了') : [k.mine?.data.r && hole(app.me, k.mine, 'me'), ...k.others.filter((o) => o.r && (o.r.sealed || o.r.data.r)).slice(0, 4).map((o) => hole(o.p, o.r.sealed ? null : o.r, o.p))];
}

export function openFilm(app, id, o = {}) {
  const s = app.store, notes = pages(40), said = draft('watch.say.' + id); let pick = 0, say = said.get() || '', edit = false, fell = false, opened = new Set(), was = null, spoil = false, quick;
  return app.page((v) => {
    const x0 = s.get(id); v.title(x0?.title || '片子'); let head = x0?.title;
    v.el.classList.add('watch-top'); v.body.addEventListener('scroll', () => v.el.classList.toggle('past', v.body.scrollTop > 96), { passive: true });   // 片名在海報旁邊已經很大了，捲過去才在頂列出現
    v.right(itemMenu(app, () => { const x = s.get(id); if (!x) return []; const seen = iSaw(x), own = myMark(x, 'seen'); return [
      { icon: 'pencil', label: '改片子', run: () => editFilm(app, x).catch((e) => app.stage.fail(e)) },
      !x.data.on && (x.data.day || seen) && { icon: 'repeat', label: '再看一次', run: () => planFilm(app, x) },
      seen && scores(app, x).mine && { icon: 'ticket', label: '重打分數', run: () => { edit = true; const m = scores(app, x).mine; pick = m.data.r || 0; say = m.body; v.redraw(); } },
      x.data.day && { icon: 'calendar', label: '改看的日期和人', run: () => sawFilm(app, x) },
      own && !own.no && { icon: 'undo', label: '我其實還沒看', run: () => s.mark(id, 'seen', null).catch((e) => app.stage.fail(e)) },
      x.data.day && (x.data.with || []).includes(app.me) && { icon: own?.no ? 'eye' : 'eye-off', label: own?.no ? '那天我有去' : '那天我沒去', run: () => s.mark(id, 'seen', own?.no ? null : { no: 1 }).catch((e) => app.stage.fail(e)) },
      { icon: 'send', label: '發到聊天', run: () => app.share(x).catch((e) => app.stage.fail(e)) },
      (x.author === app.me || app.lead) && { icon: 'trash', label: '從片單拿掉', bad: true, run: () => toss(app, id, '拿掉了').then(() => v.close(), (e) => app.stage.fail(e)) }]; }));

    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ icon: 'film', title: '這部片子已經不在片單裡了', action: { label: '回片單', onclick: () => v.close() } });
      if (x.title !== head) v.title(head = x.title);
      const d = x.data, seen = iSaw(x), k = scores(app, x), seers = seenBy(x), sealed = k.others.filter((q) => q.r?.sealed).map((q) => q.p);
      if (was) for (const p of was) if (!sealed.includes(p)) opened.add(p); was = sealed;   // 剛剛還蓋著、現在打開了：翻一次
      foot(x, seen);
      return h('div.watch-film', { style: paper(x) },
        h('header.watch-hero', h('button.watch-hero-p', { 'aria-label': d.pic ? '看海報' : '換一張海報', onclick: d.pic ? () => app.stage.viewer([{ src: () => blobURL(d.pic), text: x.title }]) : app.run(() => s.save(id, { data: { art: (+d.art || 0) + 1 } }, { force: true })) }, bill(x)),
          h('div.watch-hero-x', h('h1', { 'data-no-hans': '' }, x.title), d.alt && h('p.alt', { 'data-no-hans': '', lang: 'en' }, d.alt),
            h('dl', [['導演', d.by], ['年份', d.y], ['片長', d.min && d.min + ' 分'], ['哪裡看', d.at]].filter((f) => f[1]).map(([a, b]) => h('div', { key: a }, h('dt', a), h('dd', { 'data-no-hans': '' }, b)))))),
        h('div.watch-page',
          x.body && h('p.watch-lede', { 'data-no-hans': '' }, x.body, h('small', (x.author === app.me ? '我' : app.room.nameOf(x.author)) + '加的')),
          d.on ? plan(x) : null,
          !seen && (!d.on || wants(x).length) && wish(x), seen || seers.length ? ticket(x, k, seen, seers) : null, talk(x, seen)));
    });

    const plan = (x) => { const t = time.fromKey(x.data.on), g = time.dayGap(t, s.now()); return h('button.watch-slot', { key: 'slot', onclick: () => planFilm(app, x) }, h('b', String(new Date(t).getDate())), h('span', h('strong', time.weekday(t) + (x.data.time ? ' ' + x.data.time : '')), h('small', [new Date(t).getMonth() + 1 + ' 月', x.data.place, x.data.to?.length && !app.room.direct && people(app, x.data.to)].filter(Boolean).join('　'))), h('em', g === 0 ? '今天' : g > 0 ? '還有 ' + g + ' 天' : '過了 ' + -g + ' 天')); };
    const wish = (x) => { const w = wants(x), on = w.includes(app.me), rest = w.filter((p) => p !== app.me); return h('div.watch-wish', { key: 'wish' }, h('span.f', w.map((p) => avatar(app.room.person(p), 32)), h('span', w.length ? (rest.length === app.room.others.length && on && app.room.people.length > 1 ? (app.room.direct ? '兩個人都想看' : '大家都想看') : people(app, on ? [app.me, ...rest] : rest) + '想看') : '還沒有人說想看')), btn(on ? '想看' : '我也想看', () => s.mark(id, 'want', on ? null : true).catch((e) => app.stage.fail(e)), { small: true, icon: on ? 'check' : 'plus' })); };

    /** 票：上半是哪一天、和誰；下半一人一排數字 */
    const ticket = (x, k, seen, seers) => {
      const d = x.data, my = k.mine && !edit ? k.mine : null, shut = k.others.some((q) => q.r?.sealed), shape = shapeOf(app.room, app.me), on = sawOn(x) || d.day, no = days(x).length, nth = s.list('film', { where: (f) => f.data.day && (f.data.day < d.day || (f.data.day === d.day && f.made <= x.made)) }).length;
      return h('section.watch-ticket', { key: 'ticket', 'aria-label': '票根' },
        h('div.hd', h('span', on ? dayText(on) : '看過了'), d.day ? h('span', '第 ' + nth + ' 部') : null), h('b.tt', { 'data-no-hans': '' }, x.title), h('p.wh', [people(app, [...(seers.includes(app.me) ? [app.me] : []), ...seers.filter((p) => p !== app.me)]), d.at, no > 1 && '一起看了 ' + no + ' 次'].filter(Boolean).join('　')),
        h('div.watch-strips',
          seen && strip({ key: 'me', person: app.room.me, name: '我', r: my ? my.data.r : pick, shape: my?.data.s || shape, fell, set: my ? null : (n) => { if (n !== pick) { pick = n; v.redraw(); } } }),
          k.others.slice(0, 30).map((q) => strip({ key: q.p, person: app.room.person(q.p), name: app.room.nameOf(q.p), r: q.r && !q.r.sealed ? q.r.data.r : 0, shape: q.r?.data.s || shapeOf(app.room, q.p), cover: q.r?.sealed ? app.room.nameOf(q.p) + '剪好了' : '', open: opened.has(q.p) }))),
        seen && !my ? h('div.watch-do', { key: 'do' }, h('div.n', h('button.watch-shape', { onclick: shapes, 'aria-label': '換剪票鉗，現在是' + NAMES[shape] }, punch(shape, 24)), h('p', { 'aria-hidden': 'true' }, pick ? [h('b', String(pick)), '分'] : '在票上滑一下，選幾分')), area({ value: say, max: 1000, rows: 2, label: '寫一句', placeholder: '寫一句短評', oninput: (t) => { say = t; said.set(t); } }),
          h('div.go', k.mine && edit ? btn('不改了', () => { edit = false; pick = 0; v.redraw(); }) : shut ? textBtn('不打分，直接看', app.run(() => send(x, 0))) : null, btn(k.mine ? '重剪' : '剪票', app.run(() => { if (!pick) throw new Error('先在票上選幾分。'); return send(x, pick); }), { kind: 'main', icon: 'scissors' }))) : null,
        my || k.open.some((r) => r.body) ? h('div.watch-says', [my, ...k.others.map((q) => q.r)].filter((r) => r && !r.sealed && (r.body || r.data.peek)).map((r) => h('div.say', { key: r.id }, avatar(app.room.person(r.author), 28), h('p', r.body && h('span', { 'data-no-hans': '' }, r.body), r.data.peek && h('small', r.data.r ? '翻開別人的之後才打' : '沒有打分，直接看'))))) : null,
        k.open.length > 1 && k.mean != null ? h('div.watch-sum', gap(k)) : null);
    };
    const gap = (k) => { const r = k.open.map((q) => q.data.r), lo = Math.min(...r), hi = Math.max(...r); return [h('b', one(k.mean)), h('span', hi === lo ? '一模一樣' : hi - lo >= 4 ? '差了 ' + (hi - lo) + ' 分，可以吵一下' : '差 ' + (hi - lo) + ' 分')]; };
    const send = async (x, r) => {
      const k = scores(app, x), sealed = k.others.some((q) => q.r?.sealed), late = k.mine ? k.mine.data.peek || null : r ? null : 1, body = say.trim(), data = { r: r || null, s: shapeOf(app.room, app.me), peek: late };
      if (k.mine) await s.save(k.mine.id, { body, data }, { force: true }); else await s.add('review', { parent: id, body: r ? body : '', data }, reviewId(id, app.me)).catch(async (e) => { if (e.code !== 'LINK_GONE') throw e; await s.restore(reviewId(id, app.me)); await s.save(reviewId(id, app.me), { body: r ? body : '', data }, { force: true }); });
      edit = false; pick = 0; if (r) { say = ''; said.clear(); fell = true; setTimeout(() => { fell = false; }, 600); } if (sealed) await s.sync().catch(() => {}); v.redraw();
    };
    const shapes = async () => { const now = shapeOf(app.room, app.me), l = app.stage.sheet({ title: '你的剪票鉗', body: () => h('div.watch-shapes', Object.keys(SHAPES).map((q) => h('button', { key: q, 'aria-pressed': q === now, 'aria-label': NAMES[q], onclick: () => { setShape(q); l.close(); v.redraw(); } }, punch(q, 34), h('small', NAMES[q])))) }); };

    // 散場之後：看過的人聊的話。還沒看就先收著，自己決定要不要打開
    quick = h('textarea', { rows: 1, placeholder: '看完想說什麼', 'aria-label': '看完想說什麼', maxlength: 2000, oninput: (e) => { e.currentTarget.style.height = 'auto'; e.currentTarget.style.height = Math.min(140, e.currentTarget.scrollHeight) + 'px'; } });
    const post = async () => { const t = quick.value.trim(); if (!t) { quick.focus(); return; } quick.value = ''; quick.style.height = 'auto'; try { await s.add('note', { parent: id, body: t }); } catch (e) { quick.value ||= t; app.stage.fail(e); } };
    const talk = (x, seen) => {
      const all = s.list('note', { parent: id, sort: (a, b) => a.made - b.made }), shown = seen || spoil; if (!seen && !all.length) return null;
      return h('section.watch-talk', { key: 'talk' }, h('h2', '散場之後'),
        !shown ? h('button.watch-fold', { onclick: () => { spoil = true; v.redraw(); } }, icon('eye-off'), h('span', '看過的人聊了 ' + all.length + ' 句，會講到劇情'), h('b', '打開')) : [
          notes.cut(all).map((n) => { const mine = n.author === app.me, like = marks(n, 'like'), on = like.some((m) => m.p === app.me); return h('div.watch-line', { key: n.id }, avatar(app.room.person(n.author), 28), h('div', h('p', { 'data-no-hans': '' }, n.body), h('small', mine ? '我' : app.room.nameOf(n.author), '　', time.ago(n.made), mine || keeper(app) ? h('button.del', { onclick: () => toss(app, n.id).catch((e) => app.stage.fail(e)) }, '刪除') : null)), h('button.like', { 'aria-pressed': on, 'aria-label': on ? '收回喜歡' : '喜歡', onclick: () => s.mark(n.id, 'like', on ? null : true).catch((e) => app.stage.fail(e)) }, icon('heart', on ? 'fill' : undefined), like.length ? h('i', String(like.length)) : null)); }), notes.tail(all, v.redraw),
          h('div.mi-quick.watch-post', { key: 'post' }, quick, iconBtn('arrow-up', '送出', post))]);
    };
    const foot = (x, seen) => { const now = today(app), due = x.data.on && x.data.on <= now, k = seen && !x.data.on;
      v.foot(k ? null : x.data.on ? [btn('改時間', () => planFilm(app, x)), btn('看完了', () => sawFilm(app, x), { kind: due ? 'main' : undefined })] : [btn('看過了', () => sawFilm(app, x)), btn('排一天看', () => planFilm(app, x), { kind: 'main', icon: 'calendar-plus' })]); };
    if (o.talk) queueMicrotask(() => v.el.querySelector('.watch-talk')?.scrollIntoView({ block: 'start' }));
  });
}
