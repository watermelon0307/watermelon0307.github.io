// AI 主持人（小程式 host）：海龜湯、猜詞、真假話、誰是臥底、話題討論。
// 每一種都有不花虹幣的玩法（原創題庫，真人主持或自動出題）；AI 主持一局一次價格，開局之後問答不再扣。
// 開局與名字 host-kit · 遊戲中 host-play · 價格與扣款 os/social/actions.mjs
import { btn, h, icon, section } from '../social/kit.mjs';
import { GAMES, line, start } from './host-kit.mjs';
import { play } from './host-play.mjs';

export default {
  brief(app) { const n = app.store.list('game', { where: (x) => x.state !== 'done' }).length; return n ? n + ' 局進行中' : ''; },
  open(app, item) {
    const s = app.store; let shown = 20;
    const begin = async (t) => { const id = await start(app, t); if (!id) return; await s.sync().catch(() => {}); if (s.get(id)) open(id); }, open = (id) => play(app, id, begin);
    app.page((v) => {
      v.title('AI 主持人', { sub: app.room.title }); v.right(app.more([]));
      v.draw(() => {
        const all = s.list('game', { sort: (a, b) => b.made - a.made }), on = all.filter((x) => x.state !== 'done'), off = all.filter((x) => x.state === 'done').sort((a, b) => b.changed - a.changed);
        return [
          on.length ? section('進行中', { key: 'on' }, h('div.so-list', on.map((x) => line(app, x, open)))) : null,
          section('開一局', { key: 'new' }, h('div.hg-games', Object.entries(GAMES).filter(([, g]) => !g.only || !app.room.direct).map(([t, g]) => h('button', { key: t, onclick: () => begin(t) }, h('span.so-tile', { class: g.tone }, icon(g.icon)), h('b', g.name), h('small', g.sub))))),
          off.length ? section('玩過的', { key: 'off' }, h('div.so-list', off.slice(0, shown).map((x) => line(app, x, open)))) : null,
          off.length > shown ? h('div', { key: 'more', style: { padding: '16px 0', textAlign: 'center' } }, btn('查看更多', () => { shown += 20; v.redraw(); }, { small: true })) : null];
      });
    });
    if (item && s.get(item)) open(item); else if (item) app.toast('這一局已經刪除');
  }
};
