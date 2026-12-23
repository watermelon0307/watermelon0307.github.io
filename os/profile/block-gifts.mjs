// 主頁上的禮物：一層木架，擺著自己挑的那幾件（最多五件）；還沒挑就擺最近收到的。格式見 blocks.mjs。
import { h } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { style, thing, wood, whomText } from './gift-art/box.mjs';
import { openGifts, openGift, shelf } from './gifts.mjs';

export default {
  async load({ user, mine }) {
    await style(); const r = await rpc('gifts', { ...(mine ? {} : { p_user: user }), p_limit: 5 }); if (!r.open || !r.total) return null;
    return { items: r.favs?.length ? r.favs : r.items.slice(0, 4), total: r.total };
  },
  draw(d, { stage }) {
    const n = d.items.length, s = [0, 112, 104, 96, 80, 64][n];
    return h('div.gf-ledge', { style: wood() }, shelf(d.items, n, s, (g) => h('button.gf-item', { key: g.id, onclick: () => openGift(stage, { gift: g }), 'aria-label': g.name + (g.from ? '，' + whomText(g.from) + '送的' : '') }, thing(g.kind, s))));
  },
  more: (stage, { user, mine }) => openGifts(stage, mine ? {} : { user })
};
