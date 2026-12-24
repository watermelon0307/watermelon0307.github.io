// 個人主頁和次元小窩上的「周邊」：最近放上去的那一層。價格不會出現在這裡。
import { h, css, icon } from '../social/kit.mjs';
import * as time from '../social/time.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { open } from './goods/store.mjs';
import { thing } from './goods/things.mjs';
import { dues } from './goods/ledger.mjs';

export default {
  async load({ user, mine }) {
    await css(import.meta.url, './goods.css');
    if (mine) { const b = await open(); await b.sync().catch(() => {}); const own = b.goodsList.filter((x) => x.state === 'own' || x.state === 'sell'), due = dues(b).filter((x) => x.due && time.dayGap(time.fromKey(x.due)) <= 7).length; return own.length || due ? { rows: own.slice(0, 14).map((x) => ({ ...x, hue: b.hueOf(x) })), n: own.length, due } : null; }
    const r = await rpc('goods_of', { p_user: user }); return r.rows.length ? { rows: r.rows.slice(0, 14), n: r.n } : null;
  },
  draw({ rows, n, due }, { stage, user, mine }) {
    const o = mine ? {} : { user }; return h('div.dg-block.dg-shelf', h('div.dg-row', rows.map((x) => h('button.dg-stand', { key: x.id, 'aria-label': x.name, onclick: () => go(stage, 'goods', { ...o, id: x.id, row: mine ? undefined : x }) }, thing(x, { key: 't', u: .62 })))), h('div.dg-edge', h('b', n + ' 件'), due > 0 && h('button.due', { onclick: () => go(stage, 'goods', { tab: 'book' }) }, icon('bell', 14), due + ' 筆尾款快到期')));
  },
  more: (stage, { user, mine }) => go(stage, 'goods', mine ? {} : { user })
};
