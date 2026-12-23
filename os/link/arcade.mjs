// 聊天裡的小遊戲成績卡（自己玩的結果）。點了打開同一個遊戲。登記方式見 ext.mjs。
import { h, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { art } from '../den/arcade-kit.mjs';
import { GAMES } from '../den/arcade-core.mjs';
await css(import.meta.url, './arcade.css');

export default function (X) {
  X.card('card:arcade', (m) => {
    const c = m.meta.card || {}, G = GAMES[c.g]; if (!G) return h('div.la-card', { 'data-menu': '1' }, h('b', '小遊戲'));
    return h('button.la-card', { 'data-menu': '1', 'aria-label': G.name + ' ' + (c.score || ''), onclick: () => { X.setPanel(''); X.over.open((stage) => go(stage, 'arcade', { game: c.g })); } },
      h('span.t', art(c.g, 40), h('small', G.name)), c.score && h('b', { class: [...String(c.score)].length > 7 && 'long', 'data-no-hans': '' }, String(c.score), c.unit && h('i', c.unit)), c.note && h('p', { 'data-no-hans': '' }, c.note));
  });
}
