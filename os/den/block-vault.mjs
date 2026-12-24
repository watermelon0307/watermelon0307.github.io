// 個人主頁和次元小窩上的「虛擬收藏」：最近排好的痛包、書櫃、票根和郵票。
import { h, css } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { open } from './goods/store.mjs';
import { cover, wall, ratioOf, kindOf } from './vault.mjs';

export default {
  async load({ user, mine }) {
    await css(import.meta.url, './goods.css'); let rows; if (mine) { const b = await open(); await b.sync().catch(() => {}); rows = b.pageList; } else rows = (await rpc('vault_of', { p_user: user })).rows; return rows.length ? { rows } : null;
  },
  draw({ rows }, { stage, user, mine }) {
    return h('div.dg-block.vault', wall(rows).slice(0, 10).map((p) => h('button', { key: p.id, style: { '--w': Math.round(154 * ratioOf(p)) + 'px' }, 'aria-label': (p.pages < 2 && p.title) || kindOf(p.kind), onclick: () => go(stage, 'vault', { id: p.id, user: mine ? undefined : user, list: mine ? undefined : rows }) }, cover(p, !mine))));
  },
  more: (stage, { user, mine }) => go(stage, 'vault', mine ? {} : { user })
};
