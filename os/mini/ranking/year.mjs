// 一份榜單的節目單：還在投的時候是一項一項的獎，開票之後換成得獎的名字。
import { h, btn, icon, avatar, section } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { day, names, say, wide, zh } from './words.mjs';
import { chop, envelope, ink, name, pile, yearOf } from './press.mjs';
import { frozen, openForm, progress } from './home.mjs';
import { openBallot } from './ballot.mjs';
import { openShow } from './show.mjs';
import { openPoster } from './poster.mjs';

export const seen = (id) => !!prefs.peek('ranking:seen:' + id);
export const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
/** 分數怎麼來的：3 個人投了它，2 個人放第一 */
export const why = (x) => `${x.p} 分，${x.c} 個人投了它` + (x.f ? `，${x.f} 個人放第一` : '');

export function openYear(app, id) {
  const { store: s, stage, poll } = app;
  return app.page((v) => {
    v.on(poll.on(() => v.redraw())).on(prefs.on('ranking:', () => v.redraw()));
    const top = () => s.get(id), pushAward = async () => { const t = await stage.ask({ title: '加一個獎項', placeholder: '年度……', max: 20, label: '獎項的名字', ok: '加上' }); if (t?.trim()) await s.add('award', { parent: id, title: t.replace(/\s+/g, ' ').trim(), pos: s.after(poll.awards(top())) }); };
    const finish = stage.run(async () => {
      const y = top(), voted = poll.voters(y), rest = app.room.people.filter((p) => !voted.includes(p.id)).map((p) => who(app, p.id));
      if (!(await stage.confirm({ title: '現在開票？', text: (rest.length ? say`${names(rest)}還沒投。` : '大家都投過了。') + '開票之後就不能再改了。', ok: '開票' }))) return; await s.save(id, { state: 'done' }); await poll.pull(s.get(id));
    });
    v.right(app.more(() => {
      const y = top(); if (!y) return []; const boss = (app.lead || y.author === app.me) && !frozen(app), done = poll.closed(y);
      return [...(done ? [{ icon: 'play', label: '再頒一次獎', run: () => openShow(app, id) }, { icon: 'image', label: '看海報', run: () => openPoster(app, id) }] : []), { icon: 'share', label: '把榜單發到聊天', run: () => app.share(y, y.title).catch((e) => stage.fail(e)) },
        ...(boss ? ['-', !done && poll.voters(y).length > 0 && { icon: 'award', label: '現在就開票', run: finish }, { icon: 'pencil', label: '改名字和截止日', run: () => openForm(app, y) }, { icon: 'trash', label: '收掉這份榜單', bad: true, run: app.run(async () => { if (!(await stage.confirm({ title: '收掉這份榜單？', text: '提名和票會一起收起來。', ok: '收掉', danger: true }))) return; await s.drop(id); v.close(); app.toast('收掉了', { action: { label: '放回來', run: () => s.restore(id).catch((e) => stage.fail(e)) } }); }) }] : []), '-'].filter(Boolean);
    }));
    const voted = (y, a) => poll.voters(y, a).includes(app.me);
    v.draw(() => {
      const y = top(); if (!y) { v.title(''); v.foot(); return h('div.so-empty', h('h2', '這份榜單已經收掉了')); }
      v.title(app.meta.name); const done = poll.closed(y), awards = poll.awards(y), stop = frozen(app), u = poll.until(y), all = poll.voters(y);
      const head = h('header.ranking-hd', { key: 'hd', class: 'ranking-i-' + ink(y) }, h('b', { 'aria-hidden': 'true' }, yearOf(y)), h('h1', { 'data-no-hans': '' }, h('span.so-sr', yearOf(y) + ' '), name(y)), h('p', done ? say`${all.length} 個人投票，${zh(awards.length)}個獎項` : [`${zh(awards.length)}個獎項`, `每項最多投 ${y.data.n || 3} 名`, u ? day(u) + '截止' : ''].filter(Boolean).join('，')));
      if (done) return [head, ...finished(y)];

      // ── 還在投 ──
      const { all: n, mine } = progress(app, y), next = awards.find((a) => poll.nominees(a).length && !voted(y, a)), blank = !awards.some((a) => poll.nominees(a).length), boss = app.lead || y.author === app.me;
      const main = stop ? null : blank ? awards[0] && btn('開始提名', () => openBallot(app, id, awards[0].id), { kind: 'main', key: 'go' }) : next ? btn(mine ? `接著投，還有 ${n - mine} 項` : '開始投票', () => openBallot(app, id, next.id), { kind: 'main', key: 'go' }) : boss ? btn('開票', finish, { kind: 'main', key: 'end' }) : null;
      v.foot(...(main ? [main] : []));
      return [head, h('ol.ranking-aw', { key: 'aw' }, awards.map((a, i) => { const list = poll.nominees(a), cast = voted(y, a);
        return h('li', { key: a.id }, h('button', { onclick: () => openBallot(app, id, a.id) }, h('span.no', zh(i + 1)), h('span.tx', h('b', { 'data-no-hans': '' }, a.title), h('small', { 'data-no-hans': '' }, list.length ? list.map((x) => x.title).slice(0, 12).join('、') : '還沒有人提名')), cast ? h('span.vo', { role: 'img', 'aria-label': '你投過了' }, chop('投', { seed: i })) : h('span.ct', list.length ? String(list.length) : ''))); })),
        !stop && h('button.ranking-more', { key: 'more', onclick: stage.run(pushAward) }, icon('plus'), '再加一個獎項'),
        h('p.ranking-note', { key: 'who' }, !all.length ? '還沒有人投票。票是保密的，開票之前誰都看不到投了什麼。' : say`${names(all.map((p) => who(app, p)), 6)}投過票了。${!next && !boss && !stop ? (u ? '等截止就會開票。' : say`等${who(app, y.author)}開票。`) : '開票之前誰都看不到投了什麼。'}`)];
    });
    // ── 開票之後 ──
    function finished(y) {
      if (poll.idle(y)) {
        const boss = (app.lead || y.author === app.me) && !frozen(app); v.foot(...(boss ? [btn('改截止日', () => openForm(app, y), { kind: 'main', key: 'due' })] : []));
        return [h('div.ranking-ready', { key: 'idle' }, h('h2', '截止了，還沒有人投票'), h('p', boss ? '把截止日往後移，大家就可以繼續投。' : say`等${who(app, y.author)}把截止日往後移，就可以繼續投。`))];
      }
      const res = poll.results(y);
      if (!res) { v.foot(); return [h('div.ranking-wait', { key: 'w', role: 'status' }, poll.fail ? '連上網路就會出來。' : '正在開票')]; }
      const some = res.some((r) => r.list.length);
      if (some && !seen(id)) { v.foot(btn('開始頒獎', () => openShow(app, id), { kind: 'main', key: 'show', icon: 'play' })); const n = res.filter((r) => r.list.length).length; return [h('div.ranking-ready', { key: 'ready', class: 'ranking-i-' + ink(y) }, h('button.pile', { onclick: () => openShow(app, id), 'aria-label': '開始頒獎' }, pile(n - 1), envelope()), h('h2', '票都開好了'), h('p', `${zh(n)}個信封，一個一個拆。`), btn('先不要，直接看結果', () => prefs.set('ranking:seen:' + id, 1, 50), { kind: 'text' }))]; }
      v.foot(...(some ? [btn('印成海報', () => openPoster(app, id), { kind: 'main', key: 'poster', icon: 'image' })] : []));
      return [h('ol.ranking-res', { key: 'res' }, res.map(({ aw, list }, i) => { const win = list.filter((x) => x.r === 1), rest = list.filter((x) => x.r > 1).slice(0, 4);
        return h('li', { key: aw.id }, h('button', { onclick: () => openAward(app, id, aw.id), disabled: !list.length }, h('span.t', h('i', zh(i + 1)), h('span', { 'data-no-hans': '' }, aw.title)), list.length ? win.map((x) => h('b', { key: x.id, 'data-no-hans': '', class: wide(x.t) > 10 && 'long' }, x.t)) : h('b.no', '從缺'),
          h('small', !list.length ? '沒有人投' : win.length > 1 ? `並列，都是 ${win[0].p} 分` : why(win[0])), rest.length ? h('span.rs', { 'data-no-hans': '' }, rest.map((x) => h('span', { key: x.id }, h('i', String(x.r)), x.t))) : null));  }))];
    }
  });
}

/** 一個獎項的完整名次；當初說好公開的話，還有每個人的票 */
export function openAward(app, yid, aid) {
  return app.page((v) => {
    const { poll, store: s } = app; v.on(poll.on(() => v.redraw())); v.title(app.meta.name);
    v.draw(() => {
      const y = s.get(yid), aw = s.get(aid); if (!y || !aw) return h('div.so-empty', h('h2', '這個獎項已經收掉了'));
      const r = poll.results(y)?.find((x) => x.aw.id === aid), cards = (poll.of(y)?.ballots || []).filter((b) => b.a === aid), title = (x) => r?.list.find((n) => n.id === x)?.t || s.get(x)?.title || '已經拿掉的提名', max = r?.list[0]?.p || 1;
      return [h('header.ranking-hd.sub', { key: 'hd', class: 'ranking-i-' + ink(y) }, h('p', y.title), h('h1', { 'data-no-hans': '' }, aw.title), h('p', `${r?.n || 0} 個人投票`)),
        h('ol.ranking-full', { key: 'full', class: 'ranking-i-' + ink(y) }, (r?.list || []).map((x) => h('li', { key: x.id, class: x.r === 1 && 'win' }, h('i', String(x.r)), h('span', h('b', { 'data-no-hans': '' }, x.t), h('small', why(x)), h('u', { style: { width: Math.max(4, x.p / max * 100) + '%' } }))))),
        cards.length ? section('每個人的票', { key: 'cards', class: 'ranking-cards' }, h('ul', cards.map((b) => h('li', { key: b.p }, avatar(app.room.person(b.p), 32), h('div', h('b', { 'data-no-hans': '' }, who(app, b.p)), h('ol', { 'data-no-hans': '' }, b.top.map((x, i) => h('li', { key: x }, chop(i + 1, { seed: i }), title(x))))))))) : h('p.ranking-note', { key: 'no' }, y.data.open ? '' : '這份榜單說好了不公開誰投了什麼。')];
    });
  });
}
