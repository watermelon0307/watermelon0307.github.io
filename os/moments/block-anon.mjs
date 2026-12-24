// 個人主頁上的匿名箱：一個小信箱、名牌上的那句話、最近回過的一封。箱子沒開就沒有這一塊。
import { h, btn, css, icon } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';

const PROMPT = '有話想跟我說嗎';
export default {
  async load({ user }) {
    await css(import.meta.url, './anon.css');
    let d; try { d = await rpc('anon_box', { p_user: user, p_limit: 1 }); } catch (e) { if (e.code === 'LINK_NOT_FOUND') return null; throw e; }
    if (!d.open) return null;
    return d.mine ? { ...d, wait: (await rpc('anon')).n.wait } : d;
  },
  draw(d, { stage, user, mine }) {
    const last = d.items[0], open = () => go(stage, 'anon', mine ? {} : { user });
    return h('div.an-mini', h('button.box', { onclick: open, 'aria-label': mine ? '打開我的匿名箱' : '打開匿名箱' }, h('i', { 'aria-hidden': 'true' })),
      h('div.x', h('b', { 'data-no-hans': d.prompt ? '' : undefined }, d.prompt || PROMPT), last ? h('p', { 'data-no-hans': '' }, h('span', h('span.so-sr', '問，'), last.ask), h('span', h('span.so-sr', '答，'), last.answer)) : h('p', '不會知道是誰投的'),
        mine ? h('button.go', { onclick: open }, d.wait ? d.wait + ' 封還沒回' : '沒有還沒回的信', icon('chevron-right', 15)) : btn('投一封', open, { small: true, icon: 'pencil' })));
  },
  more: (stage, { user, mine }) => go(stage, 'anon', mine ? {} : { user })
};
