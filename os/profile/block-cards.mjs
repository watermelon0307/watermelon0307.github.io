// 主頁上的名片：主名片斜斜放在最上面，後面露出另外兩張，旁邊是名字和一句話。格式見 blocks.mjs。
import { h, css, nameOf } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { cardBox } from './cards/art.mjs';
import { purposeOf } from './cards/words.mjs';

export default {
  async load({ user, mine }) {
    await css(import.meta.url, './cards.css');
    const r = await rpc('card', { p_user: user }); if (!r.card) return null; return { cards: [r.card, ...r.others], who: nameOf(r.person), mine };
  },
  draw(d, { stage }) {
    const [c, ...rest] = d.cards, title = c.title || d.who, pile = [c, ...rest.slice(0, 2)].reverse();
    return h('button.pc-block', { onclick: () => go(stage, 'card', { id: c.id }), 'aria-label': purposeOf(c.purpose).name + '名片，' + title },
      h('span.pc-block-p', { class: 'n' + pile.length }, pile.map((x, i) => h('span', { key: x.id, class: 'i' + (pile.length - 1 - i) }, cardBox(x, { w: 138, h: 184, least: 112, mini: true, class: 'pc-lift' })))),
      h('span.pc-block-t', h('small', purposeOf(c.purpose).name), h('b', { 'data-no-hans': '' }, title), c.line && h('span', { 'data-no-hans': '' }, c.line), rest.length > 0 && h('em', '還有 ' + rest.length + ' 張')));
  },
  more: (stage, { user, mine }) => (mine ? go(stage, 'cards') : go(stage, 'card', { user }))
};
