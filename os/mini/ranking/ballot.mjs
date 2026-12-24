// 一張選票：依序蓋章，先蓋的是第一名；再點一次就拿掉。投完對折放進票箱，接著下一項。
import { h, icon, btn, iconBtn, input } from '../../social/kit.mjs';
import { say, wide } from './words.mjs';
import { box, chop, ink, yearOf } from './press.mjs';
import { frozen } from './home.mjs';
import { who } from './year.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const same = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);
/** 撕下來留著的存根：這張票上寫了什麼 */
const stub = (y, a, top) => h('div.ranking-stub', { key: 'stub' }, h('header', h('span', '存根'), h('span', { 'data-no-hans': '' }, a.title)), h('ol', { 'data-no-hans': '' }, top.map((x, i) => h('li', { key: x.id }, chop(i + 1, { seed: x.made % 97 }), h('b', x.title)))));
export function openBallot(app, yid, aid, replace = false) {
  const { store: s, stage, poll } = app; let pick = null, inked = null, going = null, sent = false, text = '';
  return app.push((v) => {
    v.on(s.on(() => v.redraw())).on(poll.on(() => v.redraw()));
    const year = () => s.get(yid), award = () => s.get(aid), can = () => !frozen(app) && year() && !poll.closed(year());
    const add = stage.run(async () => { const t = text.replace(/\s+/g, ' ').trim(); if (!t) return; text = ''; const el = v.inner.querySelector('#ranking-new'); if (el) el.value = ''; await s.add('nominee', { parent: aid, title: t }); });
    const library = stage.run(async () => { const m = await import('../../den/lib/works.mjs'), got = await m.pickWorks(stage, { max: 10, title: '從坑單提名' }); for (const w of got || []) { if (poll.nominees(award()).some((x) => x.title.toLowerCase() === w.title.toLowerCase())) continue; await s.add('nominee', { parent: aid, title: w.title.slice(0, 60), data: { ...(w.creator ? { by: w.creator.slice(0, 40) } : {}), w: w.id } }); } });   // 坑單是另一個功能，用到才載
    const following = () => { const y = year(), all = poll.awards(y), from = all.findIndex((a) => a.id === aid), order = [...all.slice(from + 1), ...all.slice(0, from)]; return order.filter((a) => poll.nominees(a).length && !poll.voters(y, a).includes(app.me)); };
    const go = (id) => openBallot(app, yid, id, true);
    const cast = stage.run(async () => {
      if (going || !pick) return; const top = pick, el = v.inner.querySelector('.ranking-ballot'); going = { h: el?.offsetHeight || 400, y: v.body.scrollTop, back: !top.length }; v.redraw();
      try { await Promise.all([poll.vote(year(), award(), top), new Promise((r) => setTimeout(r, still() || !top.length ? 0 : 700))]); pick = null; sent = top.length > 0; } finally { going = null; v.redraw(); }
    });
    const edit = (x) => (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改名字', run: stage.run(async () => { const t = await stage.ask({ title: '改提名', value: x.title, max: 60, label: '名字', raw: true }); if (t?.trim()) await s.save(x.id, { title: t.replace(/\s+/g, ' ').trim() }); }) }, { icon: 'feather', label: x.data.by ? '改下面那行小字' : '補一行小字', sub: '作者、歌手、在哪裡', run: stage.run(async () => { const t = await stage.ask({ title: '補一行小字', value: x.data.by || '', max: 40, label: '小字', raw: true, allowEmpty: true }); if (t != null) await s.save(x.id, { data: { by: t.trim() || null } }); }) }, { icon: 'trash', label: '拿掉這個提名', bad: true, run: app.run(async () => { await s.drop(x.id); app.toast('拿掉了', { action: { label: '放回來', run: () => s.restore(x.id).catch((er) => stage.fail(er)) } }); }) }]);
    v.right(iconBtn('library', '從我的坑單提名', library), app.more(() => { const a = award(), y = year(); if (!a || !y) return []; const mine = (app.lead || a.author === app.me || y.author === app.me) && can(); return [poll.mine(y, a).length > 0 && can() && { icon: 'undo', label: '收回我這張票', run: app.run(async () => { await poll.vote(y, a, []); sent = false; pick = null; v.redraw(); }) }, mine && { icon: 'pencil', label: '改獎項的名字', run: stage.run(async () => { const t = await stage.ask({ title: '改獎項的名字', value: a.title, max: 20, label: '獎項的名字' }); if (t?.trim()) await s.save(aid, { title: t.replace(/\s+/g, ' ').trim() }); }) }, mine && { icon: 'trash', label: '拿掉這個獎項', bad: true, run: app.run(async () => { if (poll.nominees(a).length && !(await stage.confirm({ title: '拿掉「' + a.title + '」？', text: '提名和投給它的票會一起收起來。', ok: '拿掉', danger: true }))) return; await s.drop(aid); v.close(); app.toast('拿掉了', { action: { label: '放回來', run: () => s.restore(aid).catch((e) => stage.fail(e)) } }); }) }, '-'].filter(Boolean); }));
    v.draw(() => {
      const y = year(), a = award(); if (!y || !a) { v.foot(); return h('div.so-empty', h('h2', '這個獎項已經收掉了')); }
      const all = poll.awards(y), open = can(), list = poll.nominees(a), saved = poll.mine(y, a), top = (pick || saved).filter((x) => list.some((n) => n.id === x)), max = y.data.n || 3, dirty = !!pick && !same(top, saved), nx = following(), at = all.findIndex((x) => x.id === aid) + 1; v.title(app.meta.name, { sub: `第 ${at} 項，共 ${all.length} 項` });
      const tap = (id) => () => { if (!open || going) return; const now = [...top], i = now.indexOf(id); if (i >= 0) now.splice(i, 1); else if (now.length >= max) { app.toast(`最多選 ${max} 個。點一下選好的可以拿掉。`); return; } else { now.push(id); inked = id; } pick = now; sent = false; v.redraw.now(); inked = null; };
      if (sent && !dirty) {
        v.foot(btn('改一下', () => { sent = false; v.redraw(); }, { key: 'again' }), nx.length ? btn(say`下一項：${nx[0].title}`, () => go(nx[0].id), { kind: 'main', key: 'next' }) : btn('回到節目單', () => v.close(), { kind: 'main', key: 'back' }));
        return h('div.ranking-cast', { key: 'cast', class: 'ranking-i-' + ink(y) }, box(y.title, true), h('h2', { key: 't' }, '投進去了'), h('p', { key: 'p' }, nx.length ? `還有 ${nx.length} 項等你。截止之前都可以改。` : '每一項都投完了。截止之前都可以改。'), stub(y, a, top.map((x) => s.get(x)).filter(Boolean)));
      }
      v.foot(...(!open ? [] : dirty || going ? [btn(top.length ? (saved.length && !going ? '改投這張' : '投進票箱') : '收回這張票', cast, { kind: 'main', key: 'cast', disabled: !!going })] : saved.length ? (nx.length ? [btn(say`下一項：${nx[0].title}`, () => go(nx[0].id), { kind: 'main', key: 'next' })] : []) : [btn('投進票箱', cast, { kind: 'main', key: 'cast', disabled: true })]));
      const added = saved.length ? list.filter((x) => x.made > (s.list('ballot', { parent: yid, where: (b) => b.author === app.me && b.slot === aid })[0]?.changed || Infinity)).length : 0;
      const paper = h('article.ranking-ballot', { key: 'paper' }, h('header', h('span', '選票'), h('span', yearOf(y))), h('h1', { 'data-no-hans': '', class: wide(a.title) > 8 && 'long' }, a.title),
          h('p.how', !list.length ? '還沒有人提名。先寫一個，別人才有得選。' : `依序點選，先點的是第一名。最多 ${max} 個。`),
          list.length ? h('ul', { key: 'ul' }, list.map((x) => { const r = top.indexOf(x.id) + 1, own = (x.author === app.me || app.lead) && open; return h('li', { key: x.id }, h('button.pk', { 'aria-pressed': r > 0, 'aria-label': (r ? `第 ${r} 名：` : '') + x.title, onclick: tap(x.id) }, h('span.box', r ? chop(r, { fresh: inked === x.id, seed: x.made % 97 }) : null), h('span.tx', { 'data-no-hans': '' }, h('b', x.title), x.data.by && h('small', x.data.by))), own && iconBtn('more', '更多：' + x.title, edit(x), { key: 'm' })); })) : null,
          open && h('div.nw', { key: 'nw' }, h('span.box', icon('plus')), input({ id: 'ranking-new', key: 'i', value: text, max: 60, raw: true, label: '再提名一個', placeholder: list.length ? '再提名一個' : '提名第一個', enter: 'done', oninput: (x) => { text = x; }, onenter: add }), btn('提名', add, { kind: 'text', small: true, key: 'b' })));
      if (going && !going.back) return h('div.ranking-cast.going', { key: 'cast', class: 'ranking-i-' + ink(y), style: { '--h': going.h + 'px', '--y': -going.y + 'px' } }, h('div.fly', { key: 'fly', 'aria-hidden': 'true' }, paper), box(y.title));
      return h('div.ranking-vote', { key: 'vote', class: 'ranking-i-' + ink(y) }, paper,
        added ? h('p.ranking-note', { key: 'added' }, `你投完之後多了 ${added} 個提名，要改還來得及。`) : null,
        list.length ? h('p.ranking-note', { key: 'by' }, say`提名的人：${[...new Set(list.map((x) => who(app, x.author)))].join('、')}。`) : null);
    });
  }, null, { replace });
}
