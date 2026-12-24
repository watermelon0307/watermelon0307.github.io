// AI 主持人：一座紙劇場。規則在 hostgame/plays，戲台在 hostgame/stage 和 art，每種玩法一個檔案；謎底和發牌在伺服器（20270337）。
import { css } from '../social/kit.mjs';
import { prefs } from '../social/net.mjs';
import { homePage, gamePage } from './hostgame/pages.mjs';
import { games, stand, PLAYS } from './hostgame/plays.mjs';
import { says } from './hostgame/stage.mjs';
import { titleOf } from './hostgame/desk.mjs';

export default {
  /** item 是某一局就直接進場；寫到一半的話先拿出來，進場就在 */
  async open(app, item) {
    await css(import.meta.url, './host-game.css'); const x = item && app.store.get(item), g = x?.kind === 'turn' ? app.store.get(x.parent) : x;
    await Promise.all(['host:seen', 'host:by', ...Object.keys(PLAYS).map((k) => 'host:set:' + k), ...games(app).filter((y) => y.state !== 'done').slice(0, 20).flatMap((y) => ['draft:host:' + y.id.slice(0, 13), 'host:tab:' + y.id.slice(0, 8)])].map((k) => prefs.get(k)));
    homePage(app); if (g?.kind === 'game' && PLAYS[g.data.play]) gamePage(app, g.id); else if (item) app.toast('那一局已經不在了');
  },
  brief(app) { const l = games(app).filter((g) => g.state !== 'done').map((g) => ({ g, t: stand(app, g, (p) => says(app, p)) })).filter((x) => x.t.me).sort((a, b) => b.g.changed - a.g.changed), x = l[0]; if (!x) return ''; const t = x.t.text; return titleOf(x.g) + '，' + (typeof t === 'string' ? t : '輪到你了') + (l.length > 1 ? '，還有 ' + (l.length - 1) + ' 局也在等你' : ''); }
};
