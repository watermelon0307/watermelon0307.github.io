// 共同畫板：一張紙大家一起畫。畫室在 draw/wall.mjs，畫桌在 draw/desk.mjs，筆畫怎麼同步在 draw/sync.mjs。
//   canvas 一張畫　ink 一包筆畫　snap 攤平的底稿　fold 接力的筆畫（畫完才公開）　word、guess 你畫我猜
import { css } from '../social/kit.mjs';
import { pid } from '../social/net.mjs';
import { desk, tb } from './draw/desk.mjs';
import { home, status } from './draw/wall.mjs';
import { fresh } from './draw/fresh.mjs';
import { show, finish, toss } from './draw/show.mjs';
import { turnDesk } from './draw/turn.mjs';
import { relay, part, unfold, unfolded } from './draw/relay.mjs';
import { games, newGame, round } from './draw/guess.mjs';
import { index, about } from './draw/works.mjs';
import { openFilm } from './draw/film.mjs';

await css(import.meta.url, './draw.css');

function view(app) {
  const s = app.store, open = (id, o = {}) => {
    const it = s.get(id); if (!it) { app.toast('這張畫已經不在了'); return; } const mode = it.data.mode;
    if (mode === 'guess') { round(app, id); return; }
    if (mode === 'fold') { if (it.state !== 'done') { if (o.fresh) s.save(id, { data: { c0: { p: pid(), at: Math.round(s.now()) } } }).then(() => part(app, id, 0, () => relay(app, id, { show: open, finish: hang })), (e) => app.stage.fail(e)); else relay(app, id, { show: open, finish: hang }); return; } if (!it.data.frame && !unfolded(id)) { unfold(app, id, { show: open, finish: hang }); return; } }
    if (it.state === 'done') { show(app, id, { edit: open, film: o.film }); return; }
    if (mode === 'turn') { turnDesk(app, id, { finish: end }); return; }
    desk(app, id, { done: (D) => tb('畫好了', () => { if (D.T.total) end(id); else app.toast('先畫一筆'); }), live: (D) => done(D), menu: (D) => [{ icon: 'play', label: '看縮時', run: () => { if (D.T.total) D.T.ink.drain(4000).catch(() => {}).then(() => openFilm(app, id)); else app.toast('先畫一筆'); } }, (it.author === pid() || app.lead) && { icon: 'trash', label: '丟掉這張畫', bad: true, run: () => { D.gone = true; toss(app, id, D.v); } }].filter(Boolean) });
  };
  // 對方把它掛起來了：畫桌收掉，換成牆上的樣子
  const done = (D) => { if (s.get(D.id)?.state === 'done' && !D.gone) { D.gone = true; const by = s.get(D.id).data.done?.by; if (by && by !== pid()) app.toast(app.room.nameOf(by) + '把這張畫掛起來了'); D.v.close(); open(D.id); } };
  const hang = (id, then) => finish(app, id, { then: () => { then?.(); open(id); } });
  const end = (id) => finish(app, id, { then: () => { const top = app.stage.top; if (top?.el.classList.contains('draw-desk')) top.close(); open(id); } });
  return { open, take: () => fresh(app, { made: (id) => open(id, { fresh: true }), guess: () => newGame(app) }) };
}

export default {
  open(app, item) {
    const V = view(app), page = home(app, { ...V, games }); if (!item) return page;
    const it = app.store.get(item), id = it?.kind === 'canvas' ? it.id : it?.parent; if (id && app.store.get(id)) V.open(id); else app.toast('這張畫已經不在了'); return page;
  },
  brief(app) {
    const idx = index(app), list = app.store.list('canvas').filter((x) => x.state !== 'done' && x.data.mode !== 'guess'), G = games(app); if (G?.mine) return '你畫我猜：' + G.say; const mine = list.find((it) => ['turn', 'fold'].includes(it.data.mode) && status(app, it, about(idx, it))[1]); if (mine) return (mine.title || (mine.data.mode === 'turn' ? '一人一筆' : '接力')) + '：' + status(app, mine, about(idx, mine))[0]; return list.length ? list.length + ' 張還在畫' : '';
  }
};
